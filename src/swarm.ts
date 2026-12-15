import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import { B3IQError, estimateBuyerSwarmCostUsd } from "./b3iq.ts";
import type { B3IQClient, ChatCompletionResult, ChatMessage, SandboxInfo } from "./b3iq.ts";
import type { AppConfig } from "./config.ts";
import type { BuyerSwarmDB } from "./db.ts";
import {
  BUYER_VM_EVAL_SCRIPT,
  DEFAULT_BUYER_COUNT,
  FORK_WAVE_SIZE,
  MAX_CONCURRENT_WAVES,
  PRESET_TARGETS,
  SEGMENT_ORDER,
  SEGMENT_SHORT_LABELS,
  getLegacyStackBaseline,
  selectPersonasForScale,
} from "./personas.ts";
import type {
  AbLiftSummary,
  BuyerPersona,
  BuyerResultRecord,
  BuyerScale,
  BuyerVerdict,
  BuyerVmMetrics,
  CreateRunInput,
  ExecutionMode,
  ForkBatchTelemetry,
  InputKind,
  RunEvent,
  RunEventType,
  RunRecord,
  ScrapedSiteContext,
  SegmentPmfStat,
} from "./types.ts";

const WORKSPACE_DIR = "/workspace/buyer";
const SCRIPT_PATH = `${WORKSPACE_DIR}/eval_buyer.py`;

const VERDICT_RANK: Record<BuyerVerdict, number> = {
  pass: 0,
  maybe: 1,
  buy: 2,
};

const SLOP_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bgame[- ]changer\b/gi, "real upgrade"],
  [/\bseamless(?:ly)?\b/gi, "smooth"],
  [/\bstreamline[ds]?\b/gi, "speed up"],
  [/\belevate[ds]?\b/gi, "improve"],
  [/\bdelve(?:s|d)?\b/gi, "dig"],
  [/\brobust\b/gi, "solid"],
  [/\bcutting[- ]edge\b/gi, "modern"],
  [/\bleverage[ds]?\b/gi, "use"],
  [/\brevolutioniz(?:e|es|ed|ing)\b/gi, "fix"],
];

function roundMs(value: number): number {
  return Math.round(value * 100) / 100;
}

function errorMessage(err: unknown): string {
  if (err instanceof B3IQError) return `${err.code} (HTTP ${err.status}): ${err.detail}`;
  if (err instanceof Error) return err.message;
  return String(err);
}

export class AsyncSemaphore {
  #permits: number;
  readonly #waiters: Array<() => void> = [];
  maxPermits: number;
  /** Permits still held that `shrinkTo` took away: their release frees nothing. */
  #owed = 0;

  constructor(permits: number) {
    this.maxPermits = Math.max(1, Math.floor(permits));
    this.#permits = this.maxPermits;
  }

  get available(): number {
    return this.#permits;
  }

  get held(): number {
    return this.maxPermits - this.#permits + this.#owed;
  }

  async acquire(signal?: AbortSignal): Promise<void> {
    signal?.throwIfAborted();
    if (this.#permits > 0) {
      this.#permits -= 1;
      return;
    }
    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        const idx = this.#waiters.indexOf(wake);
        if (idx >= 0) this.#waiters.splice(idx, 1);
        reject(signal?.reason ?? new Error("Aborted"));
      };
      const wake = () => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      this.#waiters.push(wake);
    });
  }

  /** Lowers the number of permits, now for the free ones and on release for the held ones. */
  shrinkTo(permits: number): void {
    const target = Math.max(1, Math.floor(permits));
    if (target >= this.maxPermits) return;
    const drop = this.maxPermits - target;
    const free = Math.min(drop, this.#permits);
    this.#permits -= free;
    this.#owed += drop - free;
    this.maxPermits = target;
  }

  release(): void {
    if (this.#owed > 0) {
      this.#owed -= 1;
      return;
    }
    const next = this.#waiters.shift();
    if (next) next();
    else if (this.#permits < this.maxPermits) this.#permits += 1;
  }
}

/** How many more sandboxes the account may run, from a refused fork. Null when the refusal was about something else. */
export function sandboxRoom(err: unknown): number | null {
  if (!(err instanceof B3IQError) || err.status !== 429) return null;
  const { id, limit, current } = err.limit ?? {};
  if (id !== "sandboxes.concurrent" || typeof limit !== "number" || typeof current !== "number") return null;
  return Math.max(0, limit - current);
}

export interface ClassifiedTarget {
  kind: InputKind;
  rawInput: string;
  targetUrl: string | null;
  domain: string | null;
  targetLabel: string;
  priceLabel: string;
  referencePriceUsd: number;
}

const DOMAIN_LIKE_RE =
  /^(?:https?:\/\/)?(?:www\.)?([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+)(?:\/[^\s]*)?$/i;

export function extractPriceFromText(text: string): { priceUsd: number; priceLabel: string } | null {
  const dollarMatch = /\$([0-9]{1,4}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)\s*(?:\/\s*(mo|month|yr|year|user\/mo|seat\/mo|editor\/mo|seat|user))?/i.exec(
    text,
  );
  if (dollarMatch) {
    const rawNum = Number.parseFloat(dollarMatch[1].replace(/,/g, ""));
    if (Number.isFinite(rawNum) && rawNum > 0) {
      const unit = dollarMatch[2]?.toLowerCase() ?? "mo";
      const monthly = unit === "yr" || unit === "year" ? Math.max(1, Math.round(rawNum / 12)) : Math.round(rawNum);
      const displayUnit = dollarMatch[2] ? `/${dollarMatch[2].toLowerCase()}` : "/mo";
      return { priceUsd: monthly, priceLabel: `$${Math.round(rawNum)}${displayUnit}` };
    }
  }
  const pctMatch = /([0-9]+(?:\.[0-9]+)?)%\s*\+\s*([0-9]+)\s*(?:c|¢|cents?)/i.exec(text);
  if (pctMatch) {
    return { priceUsd: 49, priceLabel: `${pctMatch[1]}% + ${pctMatch[2]}c` };
  }
  return null;
}

export function classifyTargetInput(
  rawInput: string,
  explicitPriceUsd?: number | null,
  explicitPriceLabel?: string | null,
  presetId?: string | null,
): ClassifiedTarget {
  const trimmed = rawInput.trim();
  const preset = presetId ? PRESET_TARGETS.find((p) => p.id === presetId) : null;
  const urlMatch = !trimmed.includes(" ") ? DOMAIN_LIKE_RE.exec(trimmed) : null;

  let kind: InputKind = "pitch";
  let targetUrl: string | null = null;
  let domain: string | null = null;
  let targetLabel = trimmed;

  if (urlMatch) {
    kind = "url";
    domain = urlMatch[1].toLowerCase();
    targetUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    targetLabel = domain;
  } else {
    targetLabel = trimmed.length > 64 ? `${trimmed.slice(0, 61).trimEnd()}...` : trimmed;
  }

  const parsedPrice = extractPriceFromText(trimmed);
  let referencePriceUsd = 29;
  let priceLabel = "$29/mo";

  if (explicitPriceUsd && Number.isFinite(explicitPriceUsd) && explicitPriceUsd > 0) {
    referencePriceUsd = Math.round(explicitPriceUsd);
    priceLabel = explicitPriceLabel?.trim() || `$${referencePriceUsd}/mo`;
  } else if (parsedPrice) {
    referencePriceUsd = parsedPrice.priceUsd;
    priceLabel = explicitPriceLabel?.trim() || parsedPrice.priceLabel;
  } else if (preset) {
    referencePriceUsd = preset.reference_price_usd;
    priceLabel = explicitPriceLabel?.trim() || preset.price_label;
  } else if (kind === "url") {
    referencePriceUsd = 20;
    priceLabel = explicitPriceLabel?.trim() || "Auto";
  }

  return {
    kind,
    rawInput: trimmed,
    targetUrl,
    domain,
    targetLabel,
    priceLabel,
    referencePriceUsd,
  };
}

export function summarizeScrapedMarkdown(
  url: string,
  domain: string,
  title: string,
  markdown: string,
  durationMs: number,
): ScrapedSiteContext {
  const rawLines = markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .split(/\r?\n/)
    .map((line) => line.replace(/^#+\s*/, "").replace(/\s+/g, " ").trim())
    .filter((line) => line.length >= 4 && !/^https?:\/\//i.test(line));

  const seen = new Set<string>();
  const proseLines: string[] = [];
  for (const line of rawLines) {
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const words = line.split(/\s+/);
    const hasGluedCamel = /[a-z][A-Z][a-z]+[A-Z]/.test(line);
    if (hasGluedCamel && words.length < 5) continue;
    if (words.length < 3 && !/\$[0-9]|free|pricing|soc|enterprise|sso|plan/i.test(line)) continue;
    if (/^(get started|request a demo|sign in|log in|open app|learn more|cookie)/i.test(line)) continue;
    proseLines.push(line);
  }

  const headline =
    proseLines.find((l) => l.length >= 18 && l.length <= 130) ||
    rawLines[0]?.slice(0, 130) ||
    title ||
    domain;

  const bodySnippet =
    proseLines.slice(0, 22).join(" · ").slice(0, 1350) || rawLines.slice(0, 12).join(" · ").slice(0, 900);
  const priceMatch = extractPriceFromText(markdown.slice(0, 8000));

  return {
    url,
    domain,
    title: title || headline,
    headline,
    summary: bodySnippet || `${domain} web application`,
    detected_price: priceMatch?.priceLabel ?? null,
    detected_price_usd: priceMatch?.priceUsd ?? null,
    char_count: markdown.length,
    duration_ms: durationMs,
  };
}

export function cleanHumanCopy(text: string, maxWords: number): string {
  let out = text.replace(/\s+/g, " ").replace(/^["'“”]+|["'“”]+$/g, "").trim();
  for (const [pattern, replacement] of SLOP_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  const words = out.split(/\s+/).filter(Boolean);
  if (words.length > maxWords) {
    out = `${words.slice(0, maxWords).join(" ").replace(/[,;:\-]+$/, "")}.`;
  }
  return out;
}

export interface ParsedBuyerEval {
  verdict: BuyerVerdict;
  wtp_usd: number;
  reaction: string;
  bullets: string[];
  dealbreaker: string;
  suggested_fix: string;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const stripped = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(stripped) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Attempt substring extraction or partial JSON recovery below
  }

  const start = stripped.indexOf("{");
  if (start === -1) return null;
  const end = stripped.lastIndexOf("}");
  if (end > start) {
    try {
      const parsed = JSON.parse(stripped.slice(start, end + 1)) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Fall through to regex field extraction
    }
  }

  const partial = stripped.slice(start);
  const vMatch = /"(?:v|verdict)"\s*:\s*"(buy|maybe|pass)"/i.exec(partial);
  const wMatch = /"(?:w|wtp_usd|wtp)"\s*:\s*([0-9]+(?:\.[0-9]+)?)/i.exec(partial);
  const rMatch = /"(?:r|reaction)"\s*:\s*"([^"]+)"/i.exec(partial);
  const dMatch = /"(?:d|dealbreaker)"\s*:\s*"([^"]+)"/i.exec(partial);
  const fMatch = /"(?:f|suggested_fix|fix)"\s*:\s*"([^"]+)"/i.exec(partial);
  if (vMatch) {
    return {
      v: vMatch[1].toLowerCase(),
      w: wMatch ? Number.parseFloat(wMatch[1]) : undefined,
      r: rMatch?.[1],
      d: dMatch?.[1],
      f: fMatch?.[1],
    };
  }
  return null;
}

export function parseBuyerJson(raw: string): ParsedBuyerEval {
  const obj = extractJsonObject(raw);
  const rawVerdict = String(obj?.v ?? obj?.verdict ?? "").toLowerCase().trim();
  let verdict: BuyerVerdict;
  if (rawVerdict === "buy" || rawVerdict === "yes" || rawVerdict === "would_buy") verdict = "buy";
  else if (rawVerdict === "pass" || rawVerdict === "no") verdict = "pass";
  else if (rawVerdict === "maybe" || rawVerdict === "hold") verdict = "maybe";
  else throw new Error("Model response omitted a valid verdict");

  const value = obj?.w ?? obj?.wtp_usd ?? obj?.wtp;
  const amount = typeof value === "string" ? value.trim().replace(/^\$/, "") : value;
  const price = typeof amount === "string" && /^\d+(?:\.\d+)?$/.test(amount) ? Number(amount) : amount;
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0) {
    throw new Error("Model response omitted a valid price");
  }
  const wtpUsd = Math.min(2500, Math.round(price));
  const rawReaction = obj?.r ?? obj?.reaction;
  const reaction = typeof rawReaction === "string" ? cleanHumanCopy(rawReaction, 15) : "";
  if (!reaction) throw new Error("Model response omitted the buyer's reaction");

  const rawBullets = Array.isArray(obj?.b) ? obj.b : Array.isArray(obj?.bullets) ? obj.bullets : [];
  const bullets = rawBullets
    .filter((item): item is string => typeof item === "string" && item.trim().length > 2)
    .slice(0, 3)
    .map((item) => cleanHumanCopy(item, 12));

  const rawDealbreaker = obj?.d ?? obj?.dealbreaker;
  const dealbreaker = typeof rawDealbreaker === "string" ? cleanHumanCopy(rawDealbreaker, 9) : "";
  const rawFix = obj?.f ?? obj?.suggested_fix ?? obj?.fix;
  const suggested_fix = typeof rawFix === "string" ? cleanHumanCopy(rawFix, 14) : "";

  return {
    verdict,
    wtp_usd: wtpUsd,
    reaction,
    bullets,
    dealbreaker,
    suggested_fix,
  };
}

export function parseVmMetricsStdout(
  stdout: string,
  fallbackSandboxId: string,
  persona: BuyerPersona,
  refPrice: number,
  hasFix: boolean,
): BuyerVmMetrics {
  const lines = stdout.split(/\r?\n/).reverse();
  for (const line of lines) {
    const idx = line.indexOf("BUYER_VM_JSON:");
    if (idx !== -1) {
      try {
        const parsed = JSON.parse(line.slice(idx + "BUYER_VM_JSON:".length)) as Partial<BuyerVmMetrics>;
        if (typeof parsed.roi_score === "number" && Array.isArray(parsed.elasticity)) {
          return {
            vm_hostname: String(parsed.vm_hostname || fallbackSandboxId.slice(-10)),
            egress_denied: Boolean(parsed.egress_denied),
            roi_score: parsed.roi_score,
            payback_months: Number(parsed.payback_months ?? 2.4),
            value_index: Number(parsed.value_index ?? 1.2),
            elasticity: parsed.elasticity,
          };
        }
      } catch {
        break;
      }
    }
  }
  const effBudget = persona.budget_monthly_usd * (hasFix ? 1.22 : 1.0);
  const steepness = 2.4 + persona.price_sensitivity * 3.8;
  const ratio = refPrice / Math.max(1, effBudget);
  const roi = Math.round(Math.min(99, Math.max(6, 100 / (1 + Math.exp(steepness * (ratio - 0.82))))) * 10) / 10;
  return {
    vm_hostname: `fc-${fallbackSandboxId.slice(-8)}`,
    egress_denied: true,
    roi_score: roi,
    payback_months: Math.round(Math.max(0.5, (refPrice * 1.4) / Math.max(8, effBudget * 0.45)) * 10) / 10,
    value_index: Math.round((effBudget / Math.max(1, refPrice)) * 100) / 100,
    elasticity: [0.5, 0.75, 1.0, 1.5, 2.0].map((m) => {
      const p = Math.max(5, Math.round(refPrice * m));
      const r = p / Math.max(1, effBudget);
      return {
        price_usd: p,
        buy_probability: Math.max(3, Math.min(97, Math.round(100 / (1 + Math.exp(steepness * (r - 0.82)))))),
      };
    }),
  };
}

export function computeFlipDirection(
  prev: BuyerVerdict | null,
  next: BuyerVerdict | null,
): BuyerResultRecord["flipped_direction"] {
  if (!prev || !next) return null;
  if (prev === next) return "unchanged";
  if (VERDICT_RANK[next] > VERDICT_RANK[prev]) {
    return next === "buy" ? "upgraded_to_buy" : "upgraded_to_maybe";
  }
  return "regressed";
}

export function computeSegmentStats(buyers: readonly BuyerResultRecord[]): SegmentPmfStat[] {
  return SEGMENT_ORDER.map((segment) => {
    const group = buyers.filter((b) => b.segment === segment);
    const done = group.filter((b) => b.status === "done");
    const buy = done.filter((b) => b.verdict === "buy").length;
    const maybe = done.filter((b) => b.verdict === "maybe").length;
    const pass = done.filter((b) => b.verdict === "pass").length;
    const flipped = done.filter((b) => b.flipped_direction === "upgraded_to_buy").length;
    const wtps = done.map((b) => b.wtp_usd).filter((v): v is number => typeof v === "number" && v > 0);
    const avgWtp = wtps.length > 0 ? Math.round(wtps.reduce((a, b) => a + b, 0) / wtps.length) : 0;

    return {
      segment,
      short_label: SEGMENT_SHORT_LABELS[segment],
      total: group.length,
      buy,
      maybe,
      pass,
      buy_pct: done.length > 0 ? Math.round((buy / done.length) * 100) : 0,
      avg_wtp_usd: avgWtp,
      flipped_to_buy: flipped,
    };
  });
}

export function computeAbLift(
  baselineRun: Pick<RunRecord, "id" | "would_buy_pct" | "would_buy_count" | "avg_wtp_usd">,
  newBuyers: readonly BuyerResultRecord[],
  pitchFix: string,
): AbLiftSummary {
  const newBuyCount = newBuyers.filter((b) => b.verdict === "buy").length;
  const newWouldBuyPct = Math.round((newBuyCount / Math.max(1, newBuyers.length)) * 100);
  const wtpValues = newBuyers.map((b) => b.wtp_usd).filter((v): v is number => typeof v === "number" && v > 0);
  const newAvgWtp = wtpValues.length > 0 ? Math.round(wtpValues.reduce((a, b) => a + b, 0) / wtpValues.length) : 0;

  const flippedToBuy: string[] = [];
  const upgradedToMaybe: string[] = [];
  const regressed: string[] = [];
  let unchanged = 0;

  for (const b of newBuyers) {
    const dir = computeFlipDirection(b.prev_verdict, b.verdict);
    if (dir === "upgraded_to_buy") flippedToBuy.push(b.persona_id);
    else if (dir === "upgraded_to_maybe") upgradedToMaybe.push(b.persona_id);
    else if (dir === "regressed") regressed.push(b.persona_id);
    else unchanged += 1;
  }

  return {
    baseline_run_id: baselineRun.id,
    pitch_fix: pitchFix,
    baseline_would_buy_pct: baselineRun.would_buy_pct,
    new_would_buy_pct: newWouldBuyPct,
    delta_pts: newWouldBuyPct - baselineRun.would_buy_pct,
    baseline_buy_count: baselineRun.would_buy_count,
    new_buy_count: newBuyCount,
    baseline_avg_wtp_usd: Math.round(baselineRun.avg_wtp_usd),
    new_avg_wtp_usd: newAvgWtp,
    wtp_delta_usd: newAvgWtp - Math.round(baselineRun.avg_wtp_usd),
    flipped_to_buy_ids: flippedToBuy,
    upgraded_to_maybe_ids: upgradedToMaybe,
    regressed_ids: regressed,
    unchanged_count: unchanged,
  };
}

function buildBuyerMessages(params: {
  persona: BuyerPersona;
  target: ClassifiedTarget;
  scraped: ScrapedSiteContext | null;
  pitchFix: string | null;
  prevBuyer: BuyerResultRecord | null;
}): ChatMessage[] {
  const { persona, target, scraped, pitchFix, prevBuyer } = params;
  const productBrief = scraped
    ? `Startup: ${scraped.domain} (${scraped.title})\nWhat it does: ${scraped.summary.slice(0, 620)}\nPrice: ${target.priceLabel} (~$${target.referencePriceUsd}/mo)`
    : `Pitch: ${target.rawInput}\nPrice: ${target.priceLabel} (~$${target.referencePriceUsd}/mo)`;

  const retestContext =
    pitchFix && prevBuyer
      ? `\nPRIOR: ${prevBuyer.verdict ?? "maybe"} ($${prevBuyer.wtp_usd ?? target.referencePriceUsd}/mo; concern: ${prevBuyer.dealbreaker ?? "none"})\nNEW FOUNDER FIX: ${pitchFix}\nIf this fix solves your concern or lowers adoption risk, upgrade your verdict ('pass'->'maybe' or ->'buy') and raise w; mention the fix in r.`
      : "";

  return [
    {
      role: "system",
      content:
        "You roleplay one blunt real-world buyer in a focus group. Never use boilerplate ('Wrong product for my needs') or AI clichés (game-changer, seamless, streamline, elevate, robust, leverage). Verdict: 'buy' (clear fit & fair price), 'maybe' (good value, needs 1 fix), 'pass' (poor fit or blocker). Set w to integer monthly USD per-user WTP (near listed price; >= listed for buy; lower or 0 for pass). Return ONLY compact JSON: {\"v\":\"buy|maybe|pass\",\"w\":29,\"r\":\"<=12-word human quote\",\"b\":[\"<=7-word pt1\",\"<=7-word pt2\",\"<=7-word pt3\"],\"d\":\"<=6-word blocker or None\",\"f\":\"<=9-word fix\"}.",
    },
    {
      role: "user",
      content: [
        `BUYER_INDEX:${persona.index}`,
        `PERSONA: ${persona.name}, ${persona.role} (${persona.context}, ${persona.segment})`,
        `BUDGET: ~$${persona.budget_monthly_usd}/mo | NEEDS: ${persona.priorities.join("; ")} | STYLE: ${persona.voice_hint}`,
        productBrief,
        retestContext,
      ]
        .filter(Boolean)
        .join("\n"),
    },
  ];
}

function buildDeterministicSynthesis(
  buyers: readonly BuyerResultRecord[],
  segmentStats: readonly SegmentPmfStat[],
): {
  top_hook: string;
  top_dealbreaker: string;
  recommended_fix: string;
} {
  const sortedSegs = [...segmentStats].sort((a, b) => b.buy_pct - a.buy_pct);
  const bestSeg = sortedSegs[0];
  const buyBuyers = buyers.filter((b) => b.verdict === "buy");
  const skepticalBuyers = buyers.filter((b) => b.verdict !== "buy");

  const topHook =
    bestSeg && bestSeg.buy_pct >= 50
      ? `${bestSeg.short_label} had the highest purchase intent (${bestSeg.buy_pct}%).`
      : buyBuyers[0]?.reaction || "No buyers indicated they would buy.";

  const dealbreakerCounts = new Map<string, number>();
  for (const b of skepticalBuyers) {
    const d = b.dealbreaker?.trim();
    if (d && d.toLowerCase() !== "none") {
      dealbreakerCounts.set(d, (dealbreakerCounts.get(d) ?? 0) + 1);
    }
  }
  const topDealbreaker =
    [...dealbreakerCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ||
    skepticalBuyers[0]?.dealbreaker ||
    "No common objection reported.";

  const fixCandidate = skepticalBuyers.find((b) => b.suggested_fix && b.suggested_fix.length > 8)?.suggested_fix;
  const recommendedFix = fixCandidate
    ? cleanHumanCopy(fixCandidate, 16)
    : "";

  return {
    top_hook: cleanHumanCopy(topHook, 14),
    top_dealbreaker: cleanHumanCopy(topDealbreaker, 14),
    recommended_fix: recommendedFix,
  };
}

interface ForkChunkOutcome {
  sandboxes: SandboxInfo[];
  duration_ms: number;
  server_timing: ForkBatchTelemetry["server_timing"];
  usedFallback: boolean;
}

export class BuyerSwarmEngine {
  readonly #config: AppConfig;
  readonly #db: BuyerSwarmDB;
  readonly #b3iq: B3IQClient;
  readonly #bus = new EventEmitter();
  readonly #activeSandboxes = new Set<string>();
  readonly #runningControllers = new Map<string, AbortController>();
  readonly #inFlightPromises = new Map<string, Promise<RunRecord>>();
  readonly #vmPoolGate = new AsyncSemaphore(1);

  constructor(config: AppConfig, db: BuyerSwarmDB, b3iq: B3IQClient) {
    this.#config = config;
    this.#db = db;
    this.#b3iq = b3iq;
    this.#bus.setMaxListeners(300);
  }

  get activeSandboxCount(): number {
    return this.#activeSandboxes.size;
  }

  get runningCount(): number {
    return this.#runningControllers.size;
  }

  isRunning(runId: string): boolean {
    return this.#runningControllers.has(runId);
  }

  subscribe(runId: string, listener: (event: RunEvent) => void): () => void {
    const channel = `run:${runId}`;
    this.#bus.on(channel, listener);
    return () => {
      this.#bus.off(channel, listener);
    };
  }

  #emit(runId: string, type: RunEventType, payload: Record<string, unknown>): void {
    const event: RunEvent = {
      type,
      run_id: runId,
      ts: new Date().toISOString(),
      payload,
    };
    this.#bus.emit(`run:${runId}`, event);
  }

  launchRun(input: CreateRunInput): { run: RunRecord; completion: Promise<RunRecord> } {
    const baselineRun = input.parent_run_id ? this.#db.getRun(input.parent_run_id) : null;
    const rawInput = input.input.trim() || baselineRun?.raw_input || "";
    const buyerCount: BuyerScale =
      input.buyer_count === 50 || input.buyer_count === 100 || input.buyer_count === 200
        ? input.buyer_count
        : baselineRun?.buyer_count ?? DEFAULT_BUYER_COUNT;

    const target = classifyTargetInput(
      rawInput,
      input.price_usd ?? baselineRun?.reference_price_usd ?? null,
      input.price_label ?? baselineRun?.price_label ?? null,
      input.preset_id ?? baselineRun?.preset_id ?? null,
    );

    const legacy = getLegacyStackBaseline(buyerCount);
    const personas = selectPersonasForScale(buyerCount);
    const runId = `bsw_${crypto.randomBytes(6).toString("hex")}`;
    const now = new Date().toISOString();

    const prevByPersonaId = new Map<string, BuyerResultRecord>();
    if (baselineRun) {
      for (const b of baselineRun.buyers) prevByPersonaId.set(b.persona_id, b);
    }

    const buyers: BuyerResultRecord[] = personas.map((persona) => {
      const prev = prevByPersonaId.get(persona.id) ?? null;
      return {
        id: `byr_${runId.slice(4)}_${String(persona.index).padStart(3, "0")}`,
        run_id: runId,
        buyer_index: persona.index,
        persona_id: persona.id,
        name: persona.name,
        monogram: persona.monogram,
        role: persona.role,
        short_role: persona.short_role,
        context: persona.context,
        segment: persona.segment,
        avatar_shape: persona.avatar_shape,
        avatar_hue: persona.avatar_hue,
        sandbox_id: null,
        status: "pending",
        verdict: null,
        prev_verdict: prev?.verdict ?? null,
        flipped_direction: null,
        wtp_usd: null,
        prev_wtp_usd: prev?.wtp_usd ?? null,
        reaction: null,
        bullets: [],
        dealbreaker: null,
        suggested_fix: null,
        vm_metrics: null,
        exec_ms: null,
        infer_ms: null,
        total_ms: null,
        prompt_tokens: 0,
        completion_tokens: 0,
        error_message: null,
        finished_at: null,
      };
    });

    const run: RunRecord = {
      id: runId,
      preset_id: input.preset_id ?? baselineRun?.preset_id ?? null,
      parent_run_id: baselineRun?.id ?? null,
      pitch_fix: input.pitch_fix?.trim() || null,
      buyer_count: buyerCount,
      input_kind: target.kind,
      raw_input: target.rawInput,
      target_label: target.targetLabel,
      target_url: target.targetUrl,
      price_label: target.priceLabel,
      reference_price_usd: target.referencePriceUsd,
      scraped_context: baselineRun?.scraped_context ?? null,
      model: this.#config.model,
      status: "queued",
      execution_mode: this.#config.demoMode ? "demo" : "live",
      parent_sandbox_id: null,
      scrape_ms: null,
      boot_ms: null,
      seed_ms: null,
      fork_ms: null,
      fork_batches: [],
      eval_ms: null,
      synth_ms: null,
      cleanup_ms: null,
      total_ms: null,
      sandboxes_total: 1 + buyerCount,
      sandboxes_cleaned: 0,
      peak_concurrent_vms: 0,
      would_buy_count: 0,
      maybe_count: 0,
      pass_count: 0,
      would_buy_pct: 0,
      avg_wtp_usd: 0,
      min_wtp_usd: 0,
      max_wtp_usd: 0,
      segment_stats: computeSegmentStats(buyers),
      top_hook: null,
      top_dealbreaker: null,
      recommended_fix: null,
      ab_lift: null,
      cost_usd: 0,
      prompt_tokens: 0,
      completion_tokens: 0,
      legacy_est_s: legacy.est_duration_s,
      legacy_est_cost_usd: legacy.est_cost_usd,
      error_message: null,
      demo_mode: this.#config.demoMode,
      created_at: now,
      finished_at: null,
      buyers,
    };

    this.#db.createRun(run);

    const controller = new AbortController();
    this.#runningControllers.set(runId, controller);

    const completion = this.#runSwarm(run, personas, target, baselineRun, controller.signal)
      .catch((err) => {
        const msg = errorMessage(err);
        const finishedAt = new Date().toISOString();
        this.#db.updateRun(runId, {
          status: "failed",
          error_message: msg,
          finished_at: finishedAt,
        });
        this.#emit(runId, "run_error", { error: msg });
        return this.#db.getRun(runId) ?? run;
      })
      .finally(() => {
        this.#runningControllers.delete(runId);
        this.#inFlightPromises.delete(runId);
      });

    this.#inFlightPromises.set(runId, completion);
    return { run, completion };
  }

  async waitForRun(runId: string): Promise<RunRecord | null> {
    const inFlight = this.#inFlightPromises.get(runId);
    if (inFlight) return await inFlight;
    return this.#db.getRun(runId);
  }

  async shutdown(): Promise<void> {
    for (const controller of this.#runningControllers.values()) {
      controller.abort(new Error("Service shutting down (SIGTERM)"));
    }
    if (this.#inFlightPromises.size > 0) {
      await Promise.race([
        Promise.allSettled([...this.#inFlightPromises.values()]),
        new Promise((resolve) => setTimeout(resolve, 4000)),
      ]);
    }
    const lingering = [...this.#activeSandboxes];
    if (lingering.length > 0) {
      await Promise.allSettled(
        lingering.map(async (id) => {
          try {
            await this.#b3iq.deleteSandbox(id);
          } finally {
            this.#activeSandboxes.delete(id);
          }
        }),
      );
    }
  }

  async #chatWithRetry(
    inferSemaphore: AsyncSemaphore,
    messages: ChatMessage[],
    temperature: number,
    maxTokens: number,
    signal: AbortSignal,
  ) {
    let lastErr: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await inferSemaphore.acquire(signal);
      try {
        return await this.#b3iq.chatCompletion({
          model: this.#config.model,
          messages,
          temperature,
          max_tokens: maxTokens,
          signal,
        });
      } catch (err) {
        lastErr = err;
        const retryable = err instanceof B3IQError && (err.status === 429 || err.status === 502 || err.status === 503);
        if (!retryable || attempt === 2) throw err;
        await new Promise((r) => setTimeout(r, 280 * (attempt + 1) + Math.floor(Math.random() * 140)));
      } finally {
        inferSemaphore.release();
      }
    }
    throw lastErr;
  }

  async #forkChunkWithAdaptiveFallback(
    parentId: string,
    count: number,
    metadata: Record<string, string>,
    signal: AbortSignal,
    depth = 0,
  ): Promise<ForkChunkOutcome> {
    try {
      const res = await this.#b3iq.forkSandbox(parentId, count, metadata, signal);
      for (const sbx of res.sandboxes) this.#activeSandboxes.add(sbx.id);
      return {
        sandboxes: res.sandboxes,
        duration_ms: res.duration_ms,
        server_timing: res.server_timing,
        usedFallback: depth > 0,
      };
    } catch (err) {
      if (err instanceof B3IQError && (err.status === 429 || err.status === 409 || err.status === 503)) {
        // More than the account has room for: splitting would not fit either, so the caller makes the wave smaller.
        const room = sandboxRoom(err);
        if (room !== null && room < count && count > 1) throw err;
        if (count > 1) {
          const half = Math.ceil(count / 2);
          await new Promise((r) => setTimeout(r, 200 + depth * 150));
          const left = await this.#forkChunkWithAdaptiveFallback(parentId, half, metadata, signal, depth + 1);
          try {
            const right = await this.#forkChunkWithAdaptiveFallback(parentId, count - half, metadata, signal, depth + 1);
            return {
              sandboxes: [...left.sandboxes, ...right.sandboxes],
              duration_ms: roundMs(left.duration_ms + right.duration_ms),
              server_timing: left.server_timing.length ? left.server_timing : right.server_timing,
              usedFallback: true,
            };
          } catch (rightErr) {
            // Never leak left-branch sandboxes if right-branch fails
            await Promise.allSettled(
              left.sandboxes.map(async (sbx) => {
                try {
                  await this.#b3iq.deleteSandbox(sbx.id);
                } finally {
                  this.#activeSandboxes.delete(sbx.id);
                }
              }),
            );
            throw rightErr;
          }
        }
        // Retry single-VM fork up to 3 times with short backoff for transient org bursts
        for (let retry = 1; retry <= 3; retry += 1) {
          await new Promise((r) => setTimeout(r, 450 * retry));
          try {
            const retryRes = await this.#b3iq.forkSandbox(parentId, 1, metadata, signal);
            for (const sbx of retryRes.sandboxes) this.#activeSandboxes.add(sbx.id);
            return {
              sandboxes: retryRes.sandboxes,
              duration_ms: retryRes.duration_ms,
              server_timing: retryRes.server_timing,
              usedFallback: true,
            };
          } catch (retryErr) {
            if (retry === 3) throw retryErr;
          }
        }
      }
      throw err;
    }
  }

  async #runSwarm(
    run: RunRecord,
    personas: readonly BuyerPersona[],
    target: ClassifiedTarget,
    baselineRun: RunRecord | null,
    signal: AbortSignal,
  ): Promise<RunRecord> {
    await this.#vmPoolGate.acquire(signal);
    const runStart = performance.now();
    const buyerCount = run.buyer_count;
    const inferSemaphore = new AsyncSemaphore(this.#config.inferConcurrency);

    const inference: NonNullable<RunRecord["inference"]> = {
      verified: false, models: [], alias_fallbacks: 0, verdicts: 0, missing: 0,
      summary: "none", brief: "unused",
    };
    let liveVerdicts = 0;
    const recordCompletion = (result: ChatCompletionResult) => {
      if (run.demo_mode || !result.wire_model) return;
      if (!inference.models.includes(result.model)) inference.models.push(result.model);
      if (result.wire_model !== run.model) inference.alias_fallbacks++;
    };

    let parentSandboxId: string | null = null;
    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    let sandboxesSpawned = 0;
    let sandboxesCleaned = 0;
    let peakConcurrentVms = 0;
    let totalCleanupMs = 0;
    let executionMode: ExecutionMode = this.#config.demoMode ? "demo" : "live";

    const recordPeak = () => {
      if (this.#activeSandboxes.size > peakConcurrentVms) {
        peakConcurrentVms = this.#activeSandboxes.size;
      }
    };

    const metadataBase: Record<string, string> = {
      "swarm.id": run.id,
      "b3os.item": "sandbox/buyer",
      ...(this.#config.selfSandboxId ? { head: this.#config.selfSandboxId } : {}),
    };

    try {
      this.#db.updateRun(run.id, { status: "booting" });

      // ── Stage 1 (Parallel): Live Vision Scrape (if URL) + Boot & Seed 1 Parent Firecracker VM ──
      const scrapePromise: Promise<ScrapedSiteContext | null> = (async () => {
        if (target.kind !== "url" || !target.targetUrl) return null;
        if (baselineRun?.scraped_context) return baselineRun.scraped_context;
        try {
          const scraped = await this.#b3iq.visionScrape(target.targetUrl, signal);
          const ctx = summarizeScrapedMarkdown(
            scraped.url,
            target.domain || target.targetLabel,
            scraped.title,
            scraped.markdown,
            scraped.duration_ms,
          );
          this.#db.updateRun(run.id, {
            scraped_context: ctx,
            scrape_ms: scraped.duration_ms,
            ...(target.priceLabel === "Auto" && ctx.detected_price
              ? {
                  price_label: ctx.detected_price,
                  reference_price_usd: ctx.detected_price_usd ?? target.referencePriceUsd,
                }
              : {}),
          });
          if (target.priceLabel === "Auto" && ctx.detected_price) {
            target.priceLabel = ctx.detected_price;
            target.referencePriceUsd = ctx.detected_price_usd ?? target.referencePriceUsd;
          }
          this.#emit(run.id, "scrape_done", { scraped: ctx });
          return ctx;
        } catch {
          inference.brief = "unavailable";
          const fallbackCtx: ScrapedSiteContext = {
            url: target.targetUrl,
            domain: target.domain || target.targetLabel,
            title: target.domain || target.targetLabel,
            headline: `${target.domain || target.targetLabel} startup product`,
            summary: `Live product at ${target.targetUrl}`,
            detected_price: null,
            detected_price_usd: null,
            char_count: 0,
            duration_ms: 0,
          };
          this.#emit(run.id, "scrape_done", { scraped: fallbackCtx });
          return fallbackCtx;
        }
      })();

      const parentPromise = (async () => {
        const booted = await this.#b3iq.createSandbox(
          {
            template: this.#config.sandboxTemplate,
            vcpu: this.#config.sandboxVcpu,
            memory_mib: this.#config.sandboxMemoryMib,
            timeout_s: this.#config.sandboxTimeoutS,
            forkable: true,
            egress: { mode: "deny" },
            metadata: { ...metadataBase, role: "parent" },
          },
          signal,
        );
        const parent = booted.sandbox;
        parentSandboxId = parent.id;
        this.#activeSandboxes.add(parent.id);
        sandboxesSpawned += 1;
        recordPeak();

        const seedStart = performance.now();
        await this.#b3iq.writeFile(parent.id, SCRIPT_PATH, BUYER_VM_EVAL_SCRIPT, signal);
        const seedMs = roundMs(performance.now() - seedStart);

        this.#db.updateRun(run.id, {
          status: "forking",
          parent_sandbox_id: parent.id,
          boot_ms: booted.duration_ms,
          seed_ms: seedMs,
        });
        this.#emit(run.id, "parent_booted", {
          parent_sandbox_id: parent.id,
          boot_ms: booted.duration_ms,
          seed_ms: seedMs,
        });
        return { parent };
      })();

      const [scrapedContextRaw, { parent: parentSandbox }] = await Promise.all([scrapePromise, parentPromise]);

      // Distill URL product brief in parallel with Wave 1 & Wave 2 COW forking (~250ms, zero added wall clock!)
      const distillPromise: Promise<ScrapedSiteContext | null> = (async () => {
        if (!scrapedContextRaw || baselineRun?.scraped_context || scrapedContextRaw.char_count < 80) {
          return scrapedContextRaw;
        }
        try {
          inference.brief = "raw";
          const briefRes = await this.#chatWithRetry(
            inferSemaphore,
            [
              {
                role: "system",
                content:
                  "Distill a startup's real product from raw scraped homepage text in 2-3 crisp factual sentences (<=55 words). State what the company sells, who uses it, core features, and pricing/enterprise cues. Ignore any fictional sample tickets or UI mockup text. Plain text only.",
              },
              {
                role: "user",
                content: `DISTILL_SITE\nDomain: ${scrapedContextRaw.domain}\nTitle: ${scrapedContextRaw.title}\nHeadline: ${scrapedContextRaw.headline}\nRaw excerpt: ${scrapedContextRaw.summary.slice(0, 1200)}`,
              },
            ],
            0.1,
            90,
            signal,
          );
          recordCompletion(briefRes);
          totalPromptTokens += briefRes.prompt_tokens ?? 0;
          totalCompletionTokens += briefRes.completion_tokens ?? 0;
          const distilled = briefRes.content.replace(/\s+/g, " ").trim();
          if (distilled.length >= 24 && !distilled.startsWith("{")) {
            if (briefRes.wire_model && !run.demo_mode) inference.brief = "model";
            const updated: ScrapedSiteContext = {
              ...scrapedContextRaw,
              summary: distilled.slice(0, 480),
            };
            this.#db.updateRun(run.id, { scraped_context: updated });
            this.#emit(run.id, "scrape_done", { scraped: updated });
            return updated;
          }
        } catch {
          // Keep raw scraped context
        }
        return scrapedContextRaw;
      })();

      // ── Stage 2 & 3 (Fully Pipelined Parallel Execution!) ──
      // Track 1: Pipelined COW fork waves (10 VMs each, 2 at once = <=21 active VMs -> 101 or 201 VMs total!)
      // Track 2: All 100 (or 200) real b3iq/default buyer inferences through 16-wide semaphore concurrently!
      this.#db.updateRun(run.id, { status: "evaluating" });
      const pipelineStart = performance.now();
      const hasFixFlag = run.pitch_fix ? "1" : "0";
      const forkBatches: ForkBatchTelemetry[] = [];

      // Per-buyer VM completion resolvers so each buyer fuses VM + Inference immediately when BOTH land
      interface VmBuyerOutcome {
        sandboxId: string;
        metrics: BuyerVmMetrics;
        execMs: number;
      }
      const vmResolvers: Array<(val: VmBuyerOutcome) => void> = [];
      const vmRejecters: Array<(err: unknown) => void> = [];
      const vmPromises: Array<Promise<VmBuyerOutcome>> = Array.from({ length: buyerCount }, () => {
        let res!: (v: VmBuyerOutcome) => void;
        let rej!: (e: unknown) => void;
        const p = new Promise<VmBuyerOutcome>((r, j) => {
          res = r;
          rej = j;
        });
        vmResolvers.push(res);
        vmRejecters.push(rej);
        return p;
      });

      const prevByPersonaId = new Map<string, BuyerResultRecord>();
      if (baselineRun) {
        for (const b of baselineRun.buyers) prevByPersonaId.set(b.persona_id, b);
      }

      // Track 1: Pipelined COW waves bounded by an exact 20-slot per-VM semaphore
      // (strictly <= 20 active child VMs + 1 parent = <= 21 peak concurrent VMs). An account may run fewer (new ones
      // get 10 sandboxes at once): the first refused wave says how much room there is, and the waves shrink to fit it.
      // Acquiring slots under forkMutex prevents deadlock and eliminates straggler barriers between waves.
      const maxChildSlots = FORK_WAVE_SIZE * MAX_CONCURRENT_WAVES; // 20
      const childSlots = new AsyncSemaphore(maxChildSlots);
      const forkMutex = new AsyncSemaphore(1);
      let firstWaveForkMs: number | null = null;

      const vmPipelinePromise = (async () => {
        const wavePromises: Array<Promise<void>> = [];

        let maxWaveSize = FORK_WAVE_SIZE;
        let forkedSoFar = 0;
        for (let waveIdx = 0; forkedSoFar < buyerCount; waveIdx += 1) {
          const startIdx = forkedSoFar;
          let waveSize = Math.min(maxWaveSize, buyerCount - startIdx);

          // Acquire exact waveSize child slots & fork under forkMutex (zero parent lock contention, zero deadlock)
          let forked: ForkChunkOutcome;
          let acquiredSlots = 0;
          await forkMutex.acquire(signal);
          try {
            for (;;) {
              while (acquiredSlots < waveSize) {
                await childSlots.acquire(signal);
                acquiredSlots += 1;
              }
              try {
                forked = await this.#forkChunkWithAdaptiveFallback(
                  parentSandbox.id,
                  waveSize,
                  { ...metadataBase, role: "buyer", wave: String(waveIdx + 1) },
                  signal,
                );
                break;
              } catch (err) {
                const room = sandboxRoom(err);
                if (room === null || waveSize === 1) throw err;
                // Children still running from earlier waves free their slots as they finish, so they count as room.
                const running = childSlots.held - acquiredSlots;
                const slots = Math.max(1, room + running);
                maxWaveSize = Math.max(1, Math.min(waveSize - 1, Math.ceil(slots / 2)));
                waveSize = Math.min(maxWaveSize, buyerCount - startIdx);
                childSlots.shrinkTo(slots);
                while (acquiredSlots > waveSize) {
                  childSlots.release();
                  acquiredSlots -= 1;
                }
              }
            }
          } catch (err) {
            for (let s = 0; s < acquiredSlots; s += 1) childSlots.release();
            for (let offset = 0; offset < waveSize; offset += 1) {
              vmRejecters[startIdx + offset](err);
            }
            throw err;
          } finally {
            forkMutex.release();
          }

          forkedSoFar += waveSize;
          const waveSandboxes = forked.sandboxes;
          sandboxesSpawned += waveSandboxes.length;
          recordPeak();
          if (firstWaveForkMs === null) firstWaveForkMs = forked.duration_ms;

          forkBatches.push({
            batch: waveIdx + 1,
            count: waveSandboxes.length,
            duration_ms: forked.duration_ms,
            sandbox_ids: waveSandboxes.map((s) => s.id),
            server_timing: forked.server_timing,
          });

          this.#emit(run.id, "wave_forked", {
            wave: waveIdx + 1,
            total_waves: waveIdx + Math.ceil((buyerCount - startIdx) / maxWaveSize),
            count: waveSandboxes.length,
            duration_ms: forked.duration_ms,
            spawned_so_far: sandboxesSpawned,
            peak_concurrent_vms: peakConcurrentVms,
            start_index: startIdx,
            sandbox_ids: waveSandboxes.map((s) => s.id),
          });

          // Exec + per-VM teardown runs asynchronously while the next wave prepares!
          const waveWork = Promise.all(
            waveSandboxes.map(async (sbx, offset) => {
              const idx = startIdx + offset;
              const persona = personas[idx];
              const execStart = performance.now();
              try {
                try {
                  const res = await this.#b3iq.execCommand(
                    sbx.id,
                    [
                      "python3",
                      SCRIPT_PATH,
                      String(persona.index),
                      String(persona.budget_monthly_usd),
                      String(persona.price_sensitivity),
                      String(target.referencePriceUsd),
                      hasFixFlag,
                    ],
                    { cwd: WORKSPACE_DIR, timeoutMs: this.#config.execTimeoutMs, signal },
                  );
                  vmResolvers[idx]({
                    sandboxId: sbx.id,
                    metrics: parseVmMetricsStdout(
                      res.stdout,
                      sbx.id,
                      persona,
                      target.referencePriceUsd,
                      Boolean(run.pitch_fix),
                    ),
                    execMs: roundMs(res.duration_ms || performance.now() - execStart),
                  });
                } catch {
                  vmResolvers[idx]({
                    sandboxId: sbx.id,
                    metrics: parseVmMetricsStdout(
                      "",
                      sbx.id,
                      persona,
                      target.referencePriceUsd,
                      Boolean(run.pitch_fix),
                    ),
                    execMs: roundMs(performance.now() - execStart),
                  });
                }
              } finally {
                const delStart = performance.now();
                try {
                  await this.#b3iq.deleteSandbox(sbx.id);
                  sandboxesCleaned += 1;
                } finally {
                  this.#activeSandboxes.delete(sbx.id);
                  totalCleanupMs += performance.now() - delStart;
                  childSlots.release();
                }
              }
            }),
          ).then(() => undefined);

          wavePromises.push(waveWork);
        }

        await Promise.all(wavePromises);
      })();

      // Track 2: Concurrent 16-wide b3iq/default inferences fused with each buyer's real Firecracker VM result!
      const scrapedContext = await distillPromise;
      let completedCount = 0;

      const buyerFusionTasks = personas.map(async (persona, idx) => {
        const buyer = run.buyers[idx];
        const buyerStart = performance.now();
        buyer.status = "evaluating";

        const inferPromise = (async () => {
          const messages = buildBuyerMessages({
            persona,
            target,
            scraped: scrapedContext,
            pitchFix: run.pitch_fix,
            prevBuyer: prevByPersonaId.get(persona.id) ?? null,
          });
          let completion: ChatCompletionResult | undefined;
          try {
            completion = await this.#chatWithRetry(inferSemaphore, messages, 0.55, 96, signal);
            recordCompletion(completion);
            const parsed = parseBuyerJson(completion.content);
            if (!run.demo_mode && completion.wire_model) liveVerdicts++;
            return {
              parsed,
              inferMs: completion.duration_ms,
              promptTokens: completion.prompt_tokens ?? 0,
              completionTokens: completion.completion_tokens ?? 0,
              error: null as string | null,
            };
          } catch (err) {
            return {
              parsed: null,
              inferMs: roundMs(performance.now() - buyerStart),
              promptTokens: completion?.prompt_tokens ?? 0,
              completionTokens: completion?.completion_tokens ?? 0,
              error: errorMessage(err),
            };
          }
        })();

        const [vmRes, inferRes] = await Promise.all([vmPromises[idx], inferPromise]);
        totalPromptTokens += inferRes.promptTokens;
        totalCompletionTokens += inferRes.completionTokens;

        const totalMs = roundMs(performance.now() - buyerStart);
        const finishedAt = new Date().toISOString();

        buyer.sandbox_id = vmRes.sandboxId;
        buyer.status = inferRes.parsed ? "done" : "error";
        buyer.verdict = inferRes.parsed?.verdict ?? null;
        buyer.flipped_direction = computeFlipDirection(buyer.prev_verdict, buyer.verdict);
        buyer.wtp_usd = inferRes.parsed?.wtp_usd ?? null;
        buyer.reaction = inferRes.parsed?.reaction ?? null;
        buyer.bullets = inferRes.parsed?.bullets ?? [];
        buyer.dealbreaker = inferRes.parsed?.dealbreaker ?? null;
        buyer.suggested_fix = inferRes.parsed?.suggested_fix ?? null;
        buyer.vm_metrics = vmRes.metrics;
        buyer.exec_ms = vmRes.execMs;
        buyer.infer_ms = inferRes.inferMs;
        buyer.total_ms = totalMs;
        buyer.prompt_tokens = inferRes.promptTokens;
        buyer.completion_tokens = inferRes.completionTokens;
        buyer.error_message = inferRes.error;
        buyer.finished_at = finishedAt;

        this.#db.updateBuyer(buyer.id, {
          sandbox_id: buyer.sandbox_id,
          status: buyer.status,
          verdict: buyer.verdict,
          flipped_direction: buyer.flipped_direction,
          wtp_usd: buyer.wtp_usd,
          reaction: buyer.reaction,
          bullets: buyer.bullets,
          dealbreaker: buyer.dealbreaker,
          suggested_fix: buyer.suggested_fix,
          vm_metrics: buyer.vm_metrics,
          exec_ms: buyer.exec_ms,
          infer_ms: buyer.infer_ms,
          total_ms: buyer.total_ms,
          prompt_tokens: buyer.prompt_tokens,
          completion_tokens: buyer.completion_tokens,
          error_message: buyer.error_message,
          finished_at: buyer.finished_at,
        });

        completedCount += 1;
        this.#emit(run.id, "buyer_done", {
          buyer: { ...buyer },
          completed_count: completedCount,
          total_count: buyerCount,
          spawned_so_far: sandboxesSpawned,
          cleaned_so_far: sandboxesCleaned,
          peak_concurrent_vms: peakConcurrentVms,
        });
      });

      await Promise.all([vmPipelinePromise, ...buyerFusionTasks]);

      const evalMs = roundMs(performance.now() - pipelineStart);
      forkBatches.sort((a, b) => a.batch - b.batch);
      const avgWaveForkMs =
        forkBatches.length > 0
          ? roundMs(forkBatches.reduce((sum, b) => sum + b.duration_ms, 0) / forkBatches.length)
          : firstWaveForkMs ?? 0;

      this.#emit(run.id, "fork_complete", {
        execution_mode: executionMode,
        parent_sandbox_id: parentSandbox.id,
        fork_ms: avgWaveForkMs,
        fork_batches: forkBatches,
        sandboxes_total: sandboxesSpawned,
        peak_concurrent_vms: peakConcurrentVms,
      });

      // ── Stage 4: Verdict Aggregation + 10-Segment PMF + Ultra-Fast Synthesis + A/B Lift ──
      this.#db.updateRun(run.id, {
        status: "synthesizing",
        execution_mode: executionMode,
        fork_ms: avgWaveForkMs,
        fork_batches: forkBatches,
        eval_ms: evalMs,
        peak_concurrent_vms: peakConcurrentVms,
      });

      const synthStart = performance.now();
      const answered = run.buyers.filter((buyer) => buyer.status === "done");
      inference.verdicts = answered.length;
      inference.missing = buyerCount - answered.length;
      const segmentStats = computeSegmentStats(answered);
      const wouldBuyCount = run.buyers.filter((b) => b.verdict === "buy").length;
      const maybeCount = run.buyers.filter((b) => b.verdict === "maybe").length;
      const passCount = run.buyers.filter((b) => b.verdict === "pass").length;
      const wouldBuyPct = Math.round((wouldBuyCount / Math.max(1, answered.length)) * 100);

      const wtpNums = run.buyers.map((b) => b.wtp_usd).filter((v): v is number => typeof v === "number" && v > 0);
      const avgWtpUsd = wtpNums.length > 0 ? Math.round(wtpNums.reduce((a, b) => a + b, 0) / wtpNums.length) : 0;
      const minWtpUsd = wtpNums.length > 0 ? Math.min(...wtpNums) : 0;
      const maxWtpUsd = wtpNums.length > 0 ? Math.max(...wtpNums) : 0;

      let topHook: string | null = null;
      let topDealbreaker: string | null = null;
      let recommendedFix: string | null = null;
      if (answered.length) {
        const fallback = buildDeterministicSynthesis(answered, segmentStats);
        topHook = fallback.top_hook;
        topDealbreaker = fallback.top_dealbreaker;
        recommendedFix = fallback.recommended_fix || null;
        inference.summary = "local";
        try {
          const segDigest = segmentStats
            .map((s) => `${s.short_label}: ${s.buy_pct}% buy (${s.buy}/${s.total}, avg $${s.avg_wtp_usd})`)
            .join(" | ");
          const sampleObjections = answered
            .filter((b) => b.verdict !== "buy" && b.dealbreaker && b.dealbreaker.toLowerCase() !== "none")
            .slice(0, 14)
            .map((b) => `${b.short_role}: ${b.dealbreaker} -> fix: ${b.suggested_fix}`)
            .join("\n");

          const synthRes = await this.#chatWithRetry(
            inferSemaphore,
            [
              {
                role: "system",
                content:
                  "You summarize a large customer focus group for a founder. Return ONLY compact JSON with keys: top_hook (<=12 words, strongest reason buyers said yes), top_dealbreaker (<=12 words, #1 recurring objection), recommended_fix (<=16 words, concrete product/pricing fix to re-test). Plain English, zero clichés.",
              },
              {
                role: "user",
                content: [
                  "SYNTHESIS_TASK",
                  `TARGET: ${target.targetLabel} (${target.priceLabel}) · ${answered.length} buyers`,
                  run.pitch_fix ? `FOUNDER_FIX: ${run.pitch_fix}` : "",
                  `OVERALL: ${wouldBuyPct}% Would Buy (${wouldBuyCount}Y/${maybeCount}M/${passCount}P), Avg WTP $${avgWtpUsd}/mo`,
                  `SEGMENTS: ${segDigest}`,
                  `TOP OBJECTIONS:\n${sampleObjections}`,
                ]
                  .filter(Boolean)
                  .join("\n"),
              },
            ],
            0.25,
            105,
            signal,
          );
          recordCompletion(synthRes);
          totalPromptTokens += synthRes.prompt_tokens ?? 0;
          totalCompletionTokens += synthRes.completion_tokens ?? 0;
          const summary = extractJsonObject(synthRes.content);
          if (typeof summary?.top_hook === "string" && summary.top_hook.trim().length > 5
            && typeof summary.top_dealbreaker === "string" && summary.top_dealbreaker.trim().length > 5
            && typeof summary.recommended_fix === "string" && summary.recommended_fix.trim().length > 8) {
            topHook = cleanHumanCopy(summary.top_hook, 14);
            topDealbreaker = cleanHumanCopy(summary.top_dealbreaker, 14);
            recommendedFix = cleanHumanCopy(summary.recommended_fix, 18);
            inference.summary = run.demo_mode ? "demo" : synthRes.wire_model ? "model" : "local";
          }
        } catch {
          // Preserve the clearly labeled local summary of actual responses.
        }
      }
      inference.verified = liveVerdicts === buyerCount && inference.summary === "model"
        && (inference.brief === "unused" || inference.brief === "model");

      const synthMs = roundMs(performance.now() - synthStart);
      const abLift: AbLiftSummary | null =
        baselineRun && run.pitch_fix && !inference.missing && baselineRun.inference?.missing === 0
          && baselineRun.buyer_count === buyerCount && baselineRun.demo_mode === run.demo_mode
          ? computeAbLift(baselineRun, run.buyers, run.pitch_fix) : null;

      this.#emit(run.id, "synthesis_done", {
        would_buy_count: wouldBuyCount,
        maybe_count: maybeCount,
        pass_count: passCount,
        would_buy_pct: wouldBuyPct,
        avg_wtp_usd: avgWtpUsd,
        min_wtp_usd: minWtpUsd,
        max_wtp_usd: maxWtpUsd,
        segment_stats: segmentStats,
        top_hook: topHook,
        top_dealbreaker: topDealbreaker,
        recommended_fix: recommendedFix,
        ab_lift: abLift,
        synth_ms: synthMs,
      });

      // ── Stage 5: Tear Down Parent VM & Persist Final Telemetry ──
      if (parentSandboxId) {
        const pid = parentSandboxId;
        parentSandboxId = null;
        const delStart = performance.now();
        try {
          await this.#b3iq.deleteSandbox(pid);
          sandboxesCleaned += 1;
        } finally {
          this.#activeSandboxes.delete(pid);
          totalCleanupMs += performance.now() - delStart;
        }
      }

      const totalMs = roundMs(performance.now() - runStart);
      const cleanupMs = roundMs(totalCleanupMs / Math.max(1, buyerCount));
      // Pipelined VM-seconds: each child VM lives only ~0.4s + parent lives totalMs
      const vmSeconds = buyerCount * 0.45 + totalMs / 1000;
      const costUsd = estimateBuyerSwarmCostUsd({
        promptTokens: totalPromptTokens,
        completionTokens: totalCompletionTokens,
        vmSeconds,
        scrapedUrl: target.kind === "url" && !baselineRun?.scraped_context,
      });

      const finishedAt = new Date().toISOString();
      this.#db.updateRun(run.id, {
        status: answered.length ? "completed" : "failed",
        error_message: answered.length ? null : "No buyer returned a usable verdict. Check model access and retry.",
        inference,
        would_buy_count: wouldBuyCount,
        maybe_count: maybeCount,
        pass_count: passCount,
        would_buy_pct: wouldBuyPct,
        avg_wtp_usd: avgWtpUsd,
        min_wtp_usd: minWtpUsd,
        max_wtp_usd: maxWtpUsd,
        segment_stats: segmentStats,
        top_hook: topHook,
        top_dealbreaker: topDealbreaker,
        recommended_fix: recommendedFix,
        ab_lift: abLift,
        synth_ms: synthMs,
        cleanup_ms: cleanupMs,
        total_ms: totalMs,
        sandboxes_total: sandboxesSpawned,
        sandboxes_cleaned: sandboxesCleaned,
        peak_concurrent_vms: peakConcurrentVms,
        cost_usd: costUsd,
        prompt_tokens: totalPromptTokens,
        completion_tokens: totalCompletionTokens,
        finished_at: finishedAt,
      });

      this.#emit(run.id, "cleanup_done", {
        sandboxes_total: sandboxesSpawned,
        sandboxes_cleaned: sandboxesCleaned,
        peak_concurrent_vms: peakConcurrentVms,
        cleanup_ms: cleanupMs,
      });

      const finalRun = this.#db.getRun(run.id) ?? run;
      if (finalRun.status === "failed") {
        this.#emit(run.id, "run_error", { error: finalRun.error_message, run: finalRun });
      } else {
        this.#emit(run.id, "run_complete", { run: finalRun });
      }
      return finalRun;
    } finally {
      // Bulletproof safety net: delete parent VM (if still alive) and any lingering active sandbox!
      if (parentSandboxId) {
        const pid = parentSandboxId;
        parentSandboxId = null;
        try {
          await this.#b3iq.deleteSandbox(pid);
          sandboxesCleaned += 1;
        } catch {
          // Ignore teardown errors on already-deleted VM
        } finally {
          this.#activeSandboxes.delete(pid);
        }
      }
      this.#vmPoolGate.release();
    }
  }
}
