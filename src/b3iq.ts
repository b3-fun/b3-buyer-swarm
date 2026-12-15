import { B3IQ, B3IQError, type ClientOptions, parseServerTiming as parseTimingHeader, type ServerTiming } from "@b3iq/sdk";
import type { AppConfig } from "./config.ts";
import type { ServerTimingPhase } from "./types.ts";

export { B3IQError };

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface SandboxInfo {
  id: string;
  status: string;
  forkable?: boolean;
  metadata?: Record<string, string> | null;
}

export interface CreateSandboxParams {
  template: string;
  vcpu: number;
  memory_mib: number;
  timeout_s: number;
  forkable?: boolean;
  egress: { mode: "deny" | "public" | "allowlist"; allow?: string[] };
  metadata?: Record<string, string>;
}

export interface ForkSandboxResult {
  sandboxes: SandboxInfo[];
  server_timing: ServerTimingPhase[];
  duration_ms: number;
}

export interface ExecCommandOptions {
  cwd: string;
  timeoutMs: number;
  signal?: AbortSignal;
}

export interface ExecCommandResult {
  exit_code: number | null;
  signal: string | null;
  timed_out: boolean;
  stdout: string;
  stderr: string;
  duration_ms: number;
}

export interface ChatCompletionParams {
  model: string;
  messages: ChatMessage[];
  temperature: number;
  max_tokens?: number;
  signal?: AbortSignal;
}

export interface ChatCompletionResult {
  content: string;
  duration_ms: number;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  model: string;
  wire_model?: string;
}

export interface VisionScrapeResult {
  url: string;
  title: string;
  markdown: string;
  duration_ms: number;
}

/** What the swarm needs from B3IQ. `DemoB3IQClient` implements it offline; `HttpB3IQClient` with `@b3iq/sdk`. */
export interface B3IQClient {
  visionScrape(url: string, signal?: AbortSignal): Promise<VisionScrapeResult>;
  createSandbox(params: CreateSandboxParams, signal?: AbortSignal): Promise<{ sandbox: SandboxInfo; duration_ms: number }>;
  writeFile(sandboxId: string, filePath: string, content: string, signal?: AbortSignal): Promise<void>;
  forkSandbox(
    sandboxId: string,
    count: number,
    metadata?: Record<string, string>,
    signal?: AbortSignal,
  ): Promise<ForkSandboxResult>;
  execCommand(sandboxId: string, cmd: string[], options: ExecCommandOptions): Promise<ExecCommandResult>;
  deleteSandbox(sandboxId: string): Promise<void>;
  chatCompletion(params: ChatCompletionParams): Promise<ChatCompletionResult>;
}

/** Server-Timing phases in header order, `total` included, as the fork telemetry shows them. */
export function parseServerTiming(header: string | null): ServerTimingPhase[] {
  return timingPhases(parseTimingHeader(header));
}

function timingPhases(timing: ServerTiming): ServerTimingPhase[] {
  return timing.entries
    .filter((entry) => entry.name === "total" || entry.name in timing.phases)
    .map((entry) => ({ name: entry.name, dur_ms: roundMs(entry.dur) }));
}

/**
 * Estimates real metered USD cost on B3IQ:
 * - Co-located inference (`b3iq/default`, Qwen 3.5 9B FP8): $0.10 / 1M input, $0.30 / 1M output
 * - Firecracker microVM compute (1 vCPU / 512 MiB): ~$0.000015 / active VM-second
 * - Vision scrape: ~$0.0005 / page
 */
export function estimateBuyerSwarmCostUsd(params: {
  promptTokens: number;
  completionTokens: number;
  vmSeconds: number;
  scrapedUrl: boolean;
}): number {
  const inputCost = (Math.max(0, params.promptTokens) / 1_000_000) * 0.1;
  const outputCost = (Math.max(0, params.completionTokens) / 1_000_000) * 0.3;
  const computeCost = Math.max(0, params.vmSeconds) * 0.000015;
  const scrapeCost = params.scrapedUrl ? 0.0005 : 0;
  return Math.round((inputCost + outputCost + computeCost + scrapeCost) * 1_000_000) / 1_000_000;
}

function roundMs(value: number): number {
  return Math.round(value * 100) / 100;
}

/** One deadline for a whole call, retries included, joined with the caller's signal. */
function deadline(timeoutMs: number, signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

export class HttpB3IQClient implements B3IQClient {
  readonly #b3iq: B3IQ;
  readonly #inferTimeoutMs: number;
  readonly #scrapeTimeoutMs: number;

  /**
   * With no options the SDK finds its own way: the node's in-sandbox API when this runs as a deployed service
   * (no key; the service's `uses:` grant decides what it may call), else https://api.b3iq.org with `B3IQ_API_KEY`.
   */
  constructor(config: Pick<AppConfig, "inferTimeoutMs" | "scrapeTimeoutMs">, options: ClientOptions = {}) {
    this.#b3iq = new B3IQ(options);
    this.#inferTimeoutMs = config.inferTimeoutMs;
    this.#scrapeTimeoutMs = config.scrapeTimeoutMs;
  }

  async visionScrape(url: string, signal?: AbortSignal): Promise<VisionScrapeResult> {
    const started = performance.now();
    const page = await this.#b3iq.vision.scrape(
      { url, formats: ["markdown"], only_main_content: true },
      { signal: deadline(this.#scrapeTimeoutMs, signal) },
    );
    return {
      url: page.url,
      title: (page.metadata?.title ?? "").trim(),
      markdown: (page.markdown ?? "").trim(),
      duration_ms: roundMs(performance.now() - started),
    };
  }

  async createSandbox(
    params: CreateSandboxParams,
    signal?: AbortSignal,
  ): Promise<{ sandbox: SandboxInfo; duration_ms: number }> {
    const started = performance.now();
    const sandbox = await this.#b3iq.sandboxes.createSandbox(
      { ...params, on_idle: "stop" },
      { signal: deadline(45_000, signal) },
    );
    return { sandbox, duration_ms: roundMs(performance.now() - started) };
  }

  async writeFile(sandboxId: string, filePath: string, content: string, signal?: AbortSignal): Promise<void> {
    await this.#b3iq.sandboxes.writeFile(sandboxId, { path: filePath, mkdir: true }, content, {
      signal: deadline(25_000, signal),
    });
  }

  async forkSandbox(
    sandboxId: string,
    count: number,
    metadata?: Record<string, string>,
    signal?: AbortSignal,
  ): Promise<ForkSandboxResult> {
    const started = performance.now();
    const { data: forks, response } = await this.#b3iq.sandboxes
      // Asked once: past the org's sandbox limit a retry gets the same refusal, and the app splits the batch instead.
      .forkSandbox(sandboxId, { count, metadata }, { signal: deadline(30_000, signal), maxRetries: 0 })
      .withResponse();
    if (forks.data.length !== count) {
      throw new B3IQError({
        status: 502,
        code: "invalid_fork_response",
        detail: `Expected ${count} forked sandboxes, received ${forks.data.length}`,
      });
    }
    return {
      sandboxes: forks.data,
      server_timing: timingPhases(response.timing),
      duration_ms: roundMs(performance.now() - started),
    };
  }

  async execCommand(sandboxId: string, cmd: string[], options: ExecCommandOptions): Promise<ExecCommandResult> {
    const result = await this.#b3iq.sandboxes.exec(
      sandboxId,
      { cmd, cwd: options.cwd, timeout_ms: options.timeoutMs },
      { signal: deadline(options.timeoutMs + 10_000, options.signal) },
    );
    return { ...result, duration_ms: roundMs(result.duration_ms) };
  }

  async deleteSandbox(sandboxId: string): Promise<void> {
    try {
      await this.#b3iq.sandboxes.deleteSandbox(sandboxId, { signal: deadline(15_000) });
    } catch (err) {
      if (!(err instanceof B3IQError && err.status === 404)) throw err;
    }
  }

  async chatCompletion(params: ChatCompletionParams): Promise<ChatCompletionResult> {
    const started = performance.now();
    const signal = deadline(this.#inferTimeoutMs, params.signal);
    const ask = (model: string) =>
      this.#b3iq.infer
        .createChatCompletion(
          { model, messages: params.messages, temperature: params.temperature, max_tokens: params.max_tokens ?? 140 },
          { signal },
        )
        .withResponse();

    let wireModel = params.model;
    let answer: Awaited<ReturnType<typeof ask>>;
    try {
      answer = await ask(wireModel);
    } catch (err) {
      // A node that predates b3-fun/b3iq#3483 knows the default model only by its old name.
      const oldNode = wireModel === "b3iq/default" && B3IQError.is(err, "model_not_available") && err.status === 404;
      if (!oldNode) throw err;
      signal.throwIfAborted();
      wireModel = "b3os/default";
      answer = await ask(wireModel);
    }

    const { data, response } = answer;
    const content = data.choices[0]?.message.content ?? "";
    if (!content.trim()) {
      throw new B3IQError({
        status: 502,
        code: "empty_completion",
        detail: "Inference endpoint returned empty message content",
      });
    }
    return {
      content,
      duration_ms: roundMs(performance.now() - started),
      prompt_tokens: data.usage?.prompt_tokens ?? null,
      completion_tokens: data.usage?.completion_tokens ?? null,
      model: response.headers.get("x-b3os-model") || data.model || wireModel,
      wire_model: wireModel,
    };
  }
}
