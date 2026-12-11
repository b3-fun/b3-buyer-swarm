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
import { BUYER_PERSONAS } from "./personas.ts";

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
 * Mirrors the exact 1 parent + 3x fork(8) = 25 VM lifecycle and compact buyer JSON outputs.
 */
export class DemoB3IQClient implements B3IQClient {
  readonly fast: boolean;
  readonly activeSandboxes = new Set<string>();
  maxConcurrentInfer = 0;
  #currentInfer = 0;

  constructor(options: DemoClientOptions = {}) {
    this.fast = options.fast ?? false;
  }

  async visionScrape(url: string): Promise<VisionScrapeResult> {
    if (!this.fast) await delay(160);
    const domain = url.replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
    if (domain.includes("linear")) {
      return {
        url,
        title: "Linear — Plan and build products",
        markdown:
          "# Linear is a purpose-built tool for planning and building products.\nStreamline issues, projects, and product roadmaps. Free tier available. Basic plan $10/user/mo. Business $16/user/mo. Enterprise with SAML SSO.",
        duration_ms: 290,
      };
    }
    if (domain.includes("stripe")) {
      return {
        url,
        title: "Stripe — Financial Infrastructure to Grow Your Revenue",
        markdown:
          "# Financial infrastructure to grow your revenue.\nAccept payments, automate billing, and run global marketplaces. Transparent pricing starting at 2.9% + 30c per card charge. Custom enterprise volume discounts.",
        duration_ms: 310,
      };
    }
    return {
      url,
      title: `${domain} — Modern Software Platform`,
      markdown: `# ${domain}\nFast team workflow software with collaborative editing, APIs, and self-serve pricing starting at $19/mo.`,
      duration_ms: 280,
    };
  }

  async createSandbox(params: CreateSandboxParams): Promise<{ sandbox: SandboxInfo; duration_ms: number }> {
    if (!this.fast) await delay(45);
    const id = fakeSandboxId("sbx_parent");
    this.activeSandboxes.add(id);
    return {
      sandbox: {
        id,
        status: "running",
        forkable: params.forkable ?? true,
        metadata: params.metadata ?? null,
      },
      duration_ms: 38.4,
    };
  }

  async writeFile(): Promise<void> {
    if (!this.fast) await delay(15);
  }

  async forkSandbox(
    _sandboxId: string,
    count: number,
    metadata?: Record<string, string>,
  ): Promise<ForkSandboxResult> {
    if (!this.fast) await delay(110 + Math.floor(Math.random() * 60));
    const sandboxes: SandboxInfo[] = [];
    for (let i = 0; i < count; i += 1) {
      const id = fakeSandboxId("sbx_buyer");
      this.activeSandboxes.add(id);
      sandboxes.push({ id, status: "running", metadata: metadata ?? null });
    }
    return {
      sandboxes,
      server_timing: [
        { name: "snapshot", dur_ms: 22.1 },
        { name: "cow_clone", dur_ms: 48.5 },
        { name: "vm_resume", dur_ms: 54.2 },
      ],
      duration_ms: 142.6,
    };
  }

  async execCommand(sandboxId: string, cmd: string[], _options: ExecCommandOptions): Promise<ExecCommandResult> {
    if (!this.fast) await delay(35 + Math.floor(Math.random() * 45));
    const idx = Number.parseInt(cmd[2] ?? "0", 10) || 0;
    const budget = Number.parseFloat(cmd[3] ?? "50") || 50;
    const sensitivity = Number.parseFloat(cmd[4] ?? "0.5") || 0.5;
    const refPrice = Math.max(1, Number.parseFloat(cmd[5] ?? "29") || 29);
    const hasFix = cmd[6] === "1";

    const effBudget = budget * (hasFix ? 1.24 : 1.0);
    const steepness = 2.4 + sensitivity * 3.8;
    const ratio = refPrice / effBudget;
    const roi = Math.round(Math.min(99, Math.max(8, 100 / (1 + Math.exp(steepness * (ratio - 0.82))))) * 10) / 10;
    const payback = Math.round(Math.max(0.5, Math.min(20, (refPrice * (1.2 + sensitivity)) / Math.max(6, effBudget * 0.45))) * 10) / 10;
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
      duration_ms: 48.2,
    };
  }

  async deleteSandbox(sandboxId: string): Promise<void> {
    this.activeSandboxes.delete(sandboxId);
    if (!this.fast) await delay(10);
  }

  async chatCompletion(params: ChatCompletionParams): Promise<ChatCompletionResult> {
    this.#currentInfer += 1;
    if (this.#currentInfer > this.maxConcurrentInfer) {
      this.maxConcurrentInfer = this.#currentInfer;
    }
    try {
      if (!this.fast) await delay(140 + Math.floor(Math.random() * 220));
      const userPrompt = params.messages.map((m) => m.content).join("\n");

      if (userPrompt.includes("DISTILL_SITE")) {
        return {
          content:
            "Linear is a keyboard-fast issue tracking and product planning workspace built for modern software teams. It unifies project roadmaps, sprint cycles, GitHub sync, and automated triage starting at $10/user/mo.",
          duration_ms: 120,
          prompt_tokens: 140,
          completion_tokens: 42,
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
              ? "Fast self-serve trial plus clear starter pricing won over skeptics"
              : "Keyboard-fast workflow with immediate time savings over legacy incumbents",
            top_dealbreaker: isRetest
              ? "Enterprise procurement still wants multi-year volume discounts"
              : "Missing SOC-2 compliance proof, free trial clarity, and solo starter pricing",
            recommended_fix:
              "Add SOC-2 Type II badge, 14-day no-card free trial, and a $15/mo solo starter tier",
          }),
          duration_ms: 195,
          prompt_tokens: 180,
          completion_tokens: 58,
          model: params.model,
        };
      }

      const idxMatch = /BUYER_INDEX:(\d+)/.exec(userPrompt);
      const buyerIdx = idxMatch ? Number.parseInt(idxMatch[1], 10) : 0;
      const persona = BUYER_PERSONAS[buyerIdx] ?? BUYER_PERSONAS[0];

      // Deterministic split: ~46% buy baseline (11/24), ~79% buy after fix (19/24)
      let verdict: "buy" | "maybe" | "pass";
      if (isRetest) {
        verdict = buyerIdx % 5 === 4 ? "maybe" : buyerIdx === 21 ? "pass" : "buy";
      } else {
        if (buyerIdx % 2 === 0 && buyerIdx < 22) verdict = "buy";
        else if (buyerIdx % 3 === 1) verdict = "maybe";
        else verdict = "pass";
      }

      const baseWtp = Math.max(9, Math.round(persona.budget_monthly_usd * (verdict === "buy" ? 0.62 : verdict === "maybe" ? 0.4 : 0.2)));
      const wtp = isRetest ? Math.round(baseWtp * 1.18) : baseWtp;

      const reaction =
        verdict === "buy"
          ? isRetest
            ? `That fix solves my blocker — I would put this on the company card at $${wtp}/mo.`
            : `Clear ROI for ${persona.role.toLowerCase()} workflows; I would pay $${wtp}/mo today.`
          : verdict === "maybe"
            ? `Strong hook, but I need a 14-day trial and clear security proof before paying.`
            : `Too steep for what it replaces; ${persona.red_flags[0].toLowerCase()} kills the deal.`;

      return {
        content: JSON.stringify({
          v: verdict,
          w: wtp,
          r: reaction,
          b: [
            `Fits ${persona.priorities[0].toLowerCase()} cleanly`,
            verdict === "buy" ? `Payback under 30 days at $${wtp}/mo` : `Watch out for ${persona.red_flags[0].toLowerCase()}`,
            `Decision maker priority: ${persona.priorities[1]}`,
          ],
          d: verdict === "buy" ? "None" : persona.red_flags[0],
          f: `Publish ${persona.priorities[0].toLowerCase()} and a transparent starter plan`,
        }),
        duration_ms: 220,
        prompt_tokens: 215,
        completion_tokens: 82,
        model: params.model,
      };
    } finally {
      this.#currentInfer -= 1;
    }
  }
}
