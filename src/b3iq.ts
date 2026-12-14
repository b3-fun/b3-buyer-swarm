import type { AppConfig } from "./config.ts";
import type { ServerTimingPhase } from "./types.ts";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export class B3IQError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string;

  constructor(status: number, code: string, detail: string) {
    super(`${code} (HTTP ${status}): ${detail}`);
    this.name = "B3IQError";
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

export interface SandboxInfo {
  id: string;
  status: string;
  forkable?: boolean;
  metadata?: Record<string, string> | null;
  timing?: Record<string, number>;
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

export function parseServerTiming(header: string | null): ServerTimingPhase[] {
  if (!header) return [];
  const phases: ServerTimingPhase[] = [];
  for (const rawPart of header.split(",")) {
    const part = rawPart.trim();
    if (!part) continue;
    const segments = part.split(";").map((s) => s.trim());
    const name = segments[0];
    if (!name) continue;
    let dur: number | null = null;
    for (const seg of segments.slice(1)) {
      const match = /^dur\s*=\s*([0-9]+(?:\.[0-9]+)?)$/i.exec(seg);
      if (match) {
        dur = Number.parseFloat(match[1]);
        break;
      }
    }
    if (dur !== null && Number.isFinite(dur)) {
      phases.push({ name, dur_ms: roundMs(dur) });
    }
  }
  return phases;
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

export class HttpB3IQClient implements B3IQClient {
  readonly baseUrl: string;
  readonly apiKey: string | null;
  readonly inferTimeoutMs: number;
  readonly scrapeTimeoutMs: number;

  constructor(config: Pick<AppConfig, "b3iqApiUrl" | "b3iqApiKey" | "inferTimeoutMs" | "scrapeTimeoutMs">) {
    this.baseUrl = config.b3iqApiUrl.replace(/\/+$/, "");
    this.apiKey = config.b3iqApiKey;
    this.inferTimeoutMs = config.inferTimeoutMs;
    this.scrapeTimeoutMs = config.scrapeTimeoutMs;
  }

  #headers(extra: Record<string, string> = {}, includeInSandboxBearer = false): Record<string, string> {
    const headers: Record<string, string> = { ...extra };
    if (this.apiKey) {
      headers.authorization = `Bearer ${this.apiKey}`;
    } else if (includeInSandboxBearer) {
      headers.authorization = "Bearer in-sandbox";
    }
    return headers;
  }

  #combineSignals(timeoutMs: number, signal?: AbortSignal): AbortSignal {
    const timeout = AbortSignal.timeout(timeoutMs);
    return signal ? AbortSignal.any([signal, timeout]) : timeout;
  }

  async #parseError(res: Response, requireCode = false): Promise<B3IQError> {
    const text = await res.text().catch(() => "");
    let code = `http_${res.status}`;
    let detail = res.statusText || "request failed";
    try {
      const parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
      const errObj =
        parsed.error && typeof parsed.error === "object"
          ? (parsed.error as Record<string, unknown>)
          : parsed;
      if (typeof errObj.code === "string" && errObj.code) code = errObj.code;
      else if (typeof parsed.code === "string" && parsed.code) code = parsed.code;
      else if (!requireCode && typeof errObj.type === "string" && errObj.type) code = errObj.type;
      if (typeof errObj.detail === "string" && errObj.detail) detail = errObj.detail;
      else if (typeof errObj.message === "string" && errObj.message) detail = errObj.message;
    } catch {
      if (text.trim()) detail = text.trim().slice(0, 300);
    }
    return new B3IQError(res.status, code, detail);
  }

  async visionScrape(url: string, signal?: AbortSignal): Promise<VisionScrapeResult> {
    const started = performance.now();
    const res = await fetch(`${this.baseUrl}/v1/vision/scrape`, {
      method: "POST",
      headers: this.#headers({ "content-type": "application/json" }),
      body: JSON.stringify({
        url,
        formats: ["markdown"],
        only_main_content: true,
      }),
      signal: this.#combineSignals(this.scrapeTimeoutMs, signal),
    });

    if (!res.ok) {
      throw await this.#parseError(res);
    }

    const body = (await res.json()) as Record<string, unknown>;
    const duration_ms = roundMs(performance.now() - started);

    const dataObj = body.data && typeof body.data === "object" ? (body.data as Record<string, unknown>) : body;
    const metaObj =
      dataObj.metadata && typeof dataObj.metadata === "object"
        ? (dataObj.metadata as Record<string, unknown>)
        : body.metadata && typeof body.metadata === "object"
          ? (body.metadata as Record<string, unknown>)
          : {};

    const markdown =
      (typeof dataObj.markdown === "string" && dataObj.markdown) ||
      (typeof body.markdown === "string" && body.markdown) ||
      (typeof dataObj.text === "string" && dataObj.text) ||
      (typeof body.text === "string" && body.text) ||
      "";

    const title =
      (typeof metaObj.title === "string" && metaObj.title) ||
      (typeof dataObj.title === "string" && dataObj.title) ||
      (typeof body.title === "string" && body.title) ||
      "";

    return {
      url: (typeof dataObj.url === "string" && dataObj.url) || url,
      title: title.trim(),
      markdown: markdown.trim(),
      duration_ms,
    };
  }

  async createSandbox(
    params: CreateSandboxParams,
    signal?: AbortSignal,
  ): Promise<{ sandbox: SandboxInfo; duration_ms: number }> {
    const started = performance.now();
    const res = await fetch(`${this.baseUrl}/v1/sandboxes`, {
      method: "POST",
      headers: this.#headers({ "content-type": "application/json" }),
      body: JSON.stringify({
        template: params.template,
        vcpu: params.vcpu,
        memory_mib: params.memory_mib,
        timeout_s: params.timeout_s,
        on_idle: "stop",
        egress: params.egress,
        ...(params.forkable !== undefined ? { forkable: params.forkable } : {}),
        ...(params.metadata ? { metadata: params.metadata } : {}),
      }),
      signal: this.#combineSignals(45_000, signal),
    });

    if (!res.ok) {
      throw await this.#parseError(res);
    }
    const sandbox = (await res.json()) as SandboxInfo;
    return { sandbox, duration_ms: roundMs(performance.now() - started) };
  }

  async writeFile(sandboxId: string, filePath: string, content: string, signal?: AbortSignal): Promise<void> {
    const qs = new URLSearchParams({ path: filePath, mkdir: "1" });
    const res = await fetch(`${this.baseUrl}/v1/sandboxes/${encodeURIComponent(sandboxId)}/files?${qs}`, {
      method: "PUT",
      headers: this.#headers({ "content-type": "application/octet-stream" }),
      body: content,
      signal: this.#combineSignals(25_000, signal),
    });

    if (!res.ok) {
      throw await this.#parseError(res);
    }
    await res.text().catch(() => "");
  }

  async forkSandbox(
    sandboxId: string,
    count: number,
    metadata?: Record<string, string>,
    signal?: AbortSignal,
  ): Promise<ForkSandboxResult> {
    const started = performance.now();
    const res = await fetch(`${this.baseUrl}/v1/sandboxes/${encodeURIComponent(sandboxId)}/fork`, {
      method: "POST",
      headers: this.#headers({ "content-type": "application/json" }),
      body: JSON.stringify({
        count,
        ...(metadata ? { metadata } : {}),
      }),
      signal: this.#combineSignals(30_000, signal),
    });

    if (!res.ok) {
      throw await this.#parseError(res);
    }

    const serverTiming = parseServerTiming(res.headers.get("server-timing"));
    const body = (await res.json()) as
      | { data?: SandboxInfo[]; sandboxes?: SandboxInfo[] }
      | SandboxInfo[];
    const duration_ms = roundMs(performance.now() - started);

    const sandboxes = Array.isArray(body)
      ? body
      : Array.isArray(body.data)
        ? body.data
        : Array.isArray(body.sandboxes)
          ? body.sandboxes
          : [];

    if (sandboxes.length !== count) {
      throw new B3IQError(
        502,
        "invalid_fork_response",
        `Expected ${count} forked sandboxes, received ${sandboxes.length}`,
      );
    }

    return {
      sandboxes,
      server_timing: serverTiming,
      duration_ms,
    };
  }

  async execCommand(sandboxId: string, cmd: string[], options: ExecCommandOptions): Promise<ExecCommandResult> {
    const started = performance.now();
    const res = await fetch(`${this.baseUrl}/v1/sandboxes/${encodeURIComponent(sandboxId)}/exec`, {
      method: "POST",
      headers: this.#headers({
        "content-type": "application/json",
        accept: "application/json",
      }),
      body: JSON.stringify({
        cmd,
        cwd: options.cwd,
        timeout_ms: options.timeoutMs,
      }),
      signal: this.#combineSignals(options.timeoutMs + 10_000, options.signal),
    });

    if (!res.ok) {
      throw await this.#parseError(res);
    }

    const payload = (await res.json()) as Partial<ExecCommandResult>;
    return {
      exit_code: payload.exit_code ?? 0,
      signal: payload.signal ?? null,
      timed_out: Boolean(payload.timed_out),
      stdout: payload.stdout ?? "",
      stderr: payload.stderr ?? "",
      duration_ms:
        typeof payload.duration_ms === "number"
          ? roundMs(payload.duration_ms)
          : roundMs(performance.now() - started),
    };
  }

  async deleteSandbox(sandboxId: string): Promise<void> {
    const res = await fetch(`${this.baseUrl}/v1/sandboxes/${encodeURIComponent(sandboxId)}`, {
      method: "DELETE",
      headers: this.#headers(),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok && res.status !== 404) {
      throw await this.#parseError(res);
    }
    await res.text().catch(() => "");
  }

  async chatCompletion(params: ChatCompletionParams): Promise<ChatCompletionResult> {
    const started = performance.now();
    const signal = this.#combineSignals(this.inferTimeoutMs, params.signal);
    const request = (model: string) => fetch(`${this.baseUrl}/v1/infer/chat/completions`, {
      method: "POST",
      headers: this.#headers({ "content-type": "application/json" }, true),
      body: JSON.stringify({
        model,
        messages: params.messages,
        temperature: params.temperature,
        max_tokens: params.max_tokens ?? 140,
      }),
      signal,
    });

    let wireModel = params.model;
    let res = await request(wireModel);
    // Older nodes know only the old spelling. Neither a generic 404 nor an
    // error type alone proves this is an unrecognized model.
    if (wireModel === "b3iq/default" && res.status === 404) {
      const error = await this.#parseError(res, true);
      if (error.code !== "model_not_available") throw error;
      signal.throwIfAborted();
      wireModel = "b3os/default";
      res = await request(wireModel);
    }
    if (!res.ok) throw await this.#parseError(res);

    const data = (await res.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }> } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const duration_ms = roundMs(performance.now() - started);

    const rawContent = data.choices?.[0]?.message?.content;
    let content = "";
    if (typeof rawContent === "string") {
      content = rawContent;
    } else if (Array.isArray(rawContent)) {
      content = rawContent
        .map((part) => (typeof part.text === "string" ? part.text : ""))
        .join("");
    }

    if (!content.trim()) {
      throw new B3IQError(502, "empty_completion", "Inference endpoint returned empty message content");
    }

    return {
      content,
      duration_ms,
      prompt_tokens: typeof data.usage?.prompt_tokens === "number" ? data.usage.prompt_tokens : null,
      completion_tokens: typeof data.usage?.completion_tokens === "number" ? data.usage.completion_tokens : null,
      model: res.headers.get("x-b3os-model") || data.model || wireModel,
      wire_model: wireModel,
    };
  }
}
