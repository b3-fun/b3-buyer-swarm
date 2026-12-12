import crypto from "node:crypto";
import type {
  B3IQClient,
  ChatCompletionParams,
  ChatCompletionResult,
  CreateSandboxParams,
  ExecCommandOptions,
  ExecCommandResult,
  ForkSandboxResult,
  SandboxInfo,
  VisionScrapeResult,
} from "./b3iq.ts";
import { ALL_200_PERSONAS } from "./personas.ts";

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fakeSandboxId(prefix = "sbx_demo"): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

export interface DemoClientOptions {
  fast?: boolean;
}

/**
 * Deterministic offline simulator for local tests and `DEMO_MODE=1`.
 * Mirrors pipelined 10-VM COW fork waves (<=21 peak active VMs) across 50/100/200 buyers.
 */
export class DemoB3IQClient implements B3IQClient {
  readonly fast: boolean;
  readonly activeSandboxes = new Set<string>();
  peakActiveSandboxes = 0;
  totalSandboxesCreated = 0;
  maxConcurrentInfer = 0;
  #currentInfer = 0;

  constructor(options: DemoClientOptions = {}) {
    this.fast = options.fast ?? false;
  }

  #trackAdd(id: string): void {
    this.activeSandboxes.add(id);
    this.totalSandboxesCreated += 1;
    if (this.activeSandboxes.size > this.peakActiveSandboxes) {
      this.peakActiveSandboxes = this.activeSandboxes.size;
    }
  }

  async visionScrape(url: string): Promise<VisionScrapeResult> {
    if (!this.fast) await delay(90);
    const domain = url.replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
    if (domain.includes("linear")) {
      return {
        url,
        title: "Linear — Plan and build products",
        markdown:
          "# Linear is a purpose-built tool for planning and building products.\nIssue tracking, product roadmaps, and sprint cycles for modern teams. Basic plan $10/user/mo. Business $16/user/mo.",
        duration_ms: 140,
      };
    }
    return {
      url,
      title: `${domain} — Modern Software Platform`,
      markdown: `# ${domain}\nFast team workflow software with collaborative editing, APIs, and self-serve pricing starting at $19/mo.`,
      duration_ms: 150,
    };
  }

  async createSandbox(params: CreateSandboxParams): Promise<{ sandbox: SandboxInfo; duration_ms: number }> {
    if (!this.fast) await delay(30);
    const id = fakeSandboxId("sbx_parent");
    this.#trackAdd(id);
    return {
      sandbox: {
        id,
        status: "running",
        forkable: params.forkable ?? true,
        metadata: params.metadata ?? null,
      },
      duration_ms: 24.5,
    };
  }

  async writeFile(): Promise<void> {
    if (!this.fast) await delay(10);
  }

  async forkSandbox(
    _sandboxId: string,
    count: number,
    metadata?: Record<string, string>,
  ): Promise<ForkSandboxResult> {
    if (!this.fast) await delay(85 + Math.floor(Math.random() * 45));
    const sandboxes: SandboxInfo[] = [];
    for (let i = 0; i < count; i += 1) {
      const id = fakeSandboxId("sbx_buyer");
      this.#trackAdd(id);
      sandboxes.push({ id, status: "running", metadata: metadata ?? null });
    }
    return {
      sandboxes,
      server_timing: [
        { name: "pause", dur_ms: 0.3 },
        { name: "copy", dur_ms: 68.4 },
        { name: "start", dur_ms: 54.1 },
        { name: "total", dur_ms: 124.2 },
      ],
      duration_ms: 132.5,
    };
  }

  async execCommand(sandboxId: string, cmd: string[], _options: ExecCommandOptions): Promise<ExecCommandResult> {
    if (!this.fast) await delay(20 + Math.floor(Math.random() * 25));
    const idx = Number.parseInt(cmd[2] ?? "0", 10) || 0;
    const budget = Number.parseFloat(cmd[3] ?? "50") || 50;
    const sensitivity = Number.parseFloat(cmd[4] ?? "0.5") || 0.5;
    const refPrice = Math.max(1, Number.parseFloat(cmd[5] ?? "29") || 29);
    const hasFix = cmd[6] === "1";

    const effBudget = budget * (hasFix ? 1.24 : 1.0);
    const steepness = 2.4 + sensitivity * 3.8;
    const ratio = refPrice / effBudget;
    const roi = Math.round(Math.min(99, Math.max(8, 100 / (1 + Math.exp(steepness * (ratio - 0.82))))) * 10) / 10;
    const payback =
      Math.round(Math.max(0.5, Math.min(20, (refPrice * (1.2 + sensitivity)) / Math.max(6, effBudget * 0.45))) * 10) /
      10;
    const elasticity = [0.5, 0.75, 1.0, 1.5, 2.0].map((m) => {
      const p = Math.max(5, Math.round(refPrice * m));
      const r = p / effBudget;
      const prob = Math.max(3, Math.min(97, Math.round(100 / (1 + Math.exp(steepness * (r - 0.82))))));
      return { price_usd: p, buy_probability: prob };
    });

    const payload = {
      buyer_index: idx,
      vm_hostname: `fc-${sandboxId.slice(-8)}`,
      egress_denied: true,
      roi_score: roi,
      payback_months: payback,
      value_index: Math.round((effBudget / refPrice) * 100) / 100,
      elasticity,
    };

    return {
      exit_code: 0,
      signal: null,
      timed_out: false,
      stdout: `BUYER_VM_JSON:${JSON.stringify(payload)}\n`,
      stderr: "",
      duration_ms: 34.8,
    };
  }

  async deleteSandbox(sandboxId: string): Promise<void> {
    this.activeSandboxes.delete(sandboxId);
    if (!this.fast) await delay(4);
  }

  async chatCompletion(params: ChatCompletionParams): Promise<ChatCompletionResult> {
    this.#currentInfer += 1;
    if (this.#currentInfer > this.maxConcurrentInfer) {
      this.maxConcurrentInfer = this.#currentInfer;
    }
    try {
      if (!this.fast) await delay(45 + Math.floor(Math.random() * 75));
      const userPrompt = params.messages.map((m) => m.content).join("\n");

      if (userPrompt.includes("DISTILL_SITE")) {
        return {
          content:
            "Linear is a keyboard-fast issue tracking and product planning workspace built for software teams. It unifies sprint cycles, roadmaps, and GitHub triage starting at $10/user/mo.",
          duration_ms: 95,
          prompt_tokens: 135,
          completion_tokens: 38,
          model: params.model,
        };
      }

      const isRetest =
        userPrompt.includes("NEW FOUNDER FIX:") ||
        userPrompt.includes("FOUNDER_UPDATE:") ||
        userPrompt.includes("FOUNDER_FIX:");

      if (userPrompt.includes("SYNTHESIS_TASK")) {
        return {
          content: JSON.stringify({
            top_hook: isRetest
              ? "SOC-2 + SAML SSO and free solo plan unlocked enterprise and indie buyers"
              : "Engineering, founders, and product teams love the fast keyboard-first workflow",
            top_dealbreaker: isRetest
              ? "Per-user pricing still pinches large agencies and non-tech SMBs"
              : "Missing SOC-2 compliance proof, SAML SSO, and free viewer seats",
            recommended_fix:
              "Publish SOC-2 Type II + SAML SSO on starter plans, 14-day free trial, and free guest seats",
          }),
          duration_ms: 145,
          prompt_tokens: 210,
          completion_tokens: 55,
          model: params.model,
        };
      }

      const idxMatch = /BUYER_INDEX:(\d+)/.exec(userPrompt);
      const buyerIdx = idxMatch ? Number.parseInt(idxMatch[1], 10) : 0;
      const persona = ALL_200_PERSONAS[buyerIdx % ALL_200_PERSONAS.length];

      // Realistic segment-differentiated distribution so 10-segment PMF chart shines!
      const segIdx = Math.floor((buyerIdx % 100) / 10);
      const slot = buyerIdx % 10;
      const baseBuyThresholds = [3, 4, 8, 3, 9, 8, 5, 2, 5, 1]; // per-segment buy count out of 10
      const fixBuyThresholds = [7, 7, 9, 8, 9, 9, 8, 4, 7, 2]; // +22 pts lift on retest!
      const threshold = isRetest ? fixBuyThresholds[segIdx] : baseBuyThresholds[segIdx];

      let verdict: "buy" | "maybe" | "pass";
      if (slot < threshold) verdict = "buy";
      else if (slot < Math.min(10, threshold + 3)) verdict = "maybe";
      else verdict = "pass";

      const baseWtp = Math.max(
        10,
        Math.round(persona.budget_monthly_usd * (verdict === "buy" ? 0.58 : verdict === "maybe" ? 0.36 : 0.16)),
      );
      const wtp = isRetest ? Math.round(baseWtp * 1.15) : baseWtp;

      const reaction =
        verdict === "buy"
          ? isRetest
            ? `That fix solves my blocker — ready to roll out at $${wtp}/mo.`
            : `Clean fit for ${persona.short_role} work; worth $${wtp}/mo today.`
          : verdict === "maybe"
            ? `Strong workflow, but I need ${persona.priorities[0].toLowerCase()} first.`
            : `${persona.red_flags[0]} keeps me from paying right now.`;

      return {
        content: JSON.stringify({
          v: verdict,
          w: verdict === "pass" ? 0 : wtp,
          r: reaction,
          b: [
            `Matches ${persona.priorities[0].toLowerCase()}`,
            verdict === "buy" ? `Fast payback at $${wtp}/mo` : `Blocked by ${persona.red_flags[0].toLowerCase()}`,
            `Prioritizes ${persona.priorities[1].toLowerCase()}`,
          ],
          d: verdict === "buy" ? "None" : persona.red_flags[0],
          f: `Add ${persona.priorities[0].toLowerCase()} and starter trial`,
        }),
        duration_ms: 88,
        prompt_tokens: 185,
        completion_tokens: 68,
        model: params.model,
      };
    } finally {
      this.#currentInfer -= 1;
    }
  }
}
