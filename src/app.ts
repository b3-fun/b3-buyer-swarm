import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { AppConfig } from "./config.ts";
import type { BuyerSwarmDB } from "./db.ts";
import {
  ALL_200_PERSONAS,
  BUYER_PERSONAS_100,
  DEFAULT_BUYER_COUNT,
  PRESET_TARGETS,
  SEGMENT_ORDER,
  SEGMENT_SHORT_LABELS,
  SUPPORTED_BUYER_SCALES,
  getLegacyStackBaseline,
  selectPersonasForScale,
} from "./personas.ts";
import {
  AsyncSemaphore,
  classifyTargetInput,
  computeAbLift,
} from "./swarm.ts";
import type { BuyerSwarmEngine } from "./swarm.ts";
import type { BuyerResultRecord, BuyerScale, CreateRunInput, RunEvent } from "./types.ts";

const PUBLIC_DIR = fileURLToPath(new URL("../public", import.meta.url));
const APP_VERSION = "2.0.0";

const STATIC_FILES: Record<string, { file: string; contentType: string; binary?: boolean }> = {
  "/": { file: "index.html", contentType: "text/html; charset=utf-8" },
  "/index.html": { file: "index.html", contentType: "text/html; charset=utf-8" },
  "/b3iq-ui.css": { file: "b3iq-ui.css", contentType: "text/css; charset=utf-8" },
  "/styles.css": { file: "styles.css", contentType: "text/css; charset=utf-8" },
  "/app.js": { file: "app.js", contentType: "text/javascript; charset=utf-8" },
  "/favicon.svg": { file: "favicon.svg", contentType: "image/svg+xml" },
  "/manrope.woff2": { file: "manrope.woff2", contentType: "font/woff2", binary: true },
  "/geist-mono.woff2": { file: "geist-mono.woff2", contentType: "font/woff2", binary: true },
};

export interface AppDependencies {
  config: AppConfig;
  db: BuyerSwarmDB;
  engine: BuyerSwarmEngine;
}

export function createApp({ config, db, engine }: AppDependencies): Hono {
  const app = new Hono();

  app.use("*", async (c, next) => {
    await next();
    c.header("Cache-Control", "private, no-cache");
    c.header("X-Content-Type-Options", "nosniff");
  });

  app.get("/healthz", (c) => {
    const dbOk = db.ping();
    return c.json(
      {
        ok: dbOk,
        app: "b3-buyer-swarm",
        version: APP_VERSION,
        db: dbOk ? "ok" : "error",
        model: config.model,
        api_url: config.b3iqApiUrl,
        demo_mode: config.demoMode,
        default_buyer_count: DEFAULT_BUYER_COUNT,
        supported_scales: SUPPORTED_BUYER_SCALES,
        infer_concurrency: config.inferConcurrency,
        active_vms: engine.activeSandboxCount,
        running_runs: engine.runningCount,
        total_runs: dbOk ? db.countRuns() : 0,
      },
      dbOk ? 200 : 503,
    );
  });

  app.get("/api/presets", (c) => {
    return c.json({
      presets: PRESET_TARGETS,
      default_scale: DEFAULT_BUYER_COUNT,
      scales: SUPPORTED_BUYER_SCALES,
      segments: SEGMENT_ORDER.map((s) => ({ segment: s, short_label: SEGMENT_SHORT_LABELS[s] })),
      personas: BUYER_PERSONAS_100,
      legacy_baselines: {
        50: getLegacyStackBaseline(50),
        100: getLegacyStackBaseline(100),
        200: getLegacyStackBaseline(200),
      },
    });
  });

  app.get("/api/runs", (c) => {
    const rawLimit = c.req.query("limit");
    const limit = rawLimit ? Number.parseInt(rawLimit, 10) : 30;
    const runs = db.listRuns(Number.isFinite(limit) ? limit : 30);
    return c.json({ runs });
  });

  app.post("/api/runs", async (c) => {
    let body: Record<string, unknown>;
    try {
      body = (await c.req.json()) as Record<string, unknown>;
    } catch {
      return c.json({ error: "invalid_json", detail: "Request body must be valid JSON" }, 400);
    }

    const parsed = validateRunInput(body);
    if (!parsed.ok) {
      return c.json({ error: "validation_error", detail: parsed.error }, 400);
    }

    const { run } = engine.launchRun(parsed.value);
    return c.json({ run }, 201);
  });

  app.post("/api/runs/:id/retest", async (c) => {
    const parentId = c.req.param("id");
    const parentRun = db.getRun(parentId);
    if (!parentRun) {
      return c.json({ error: "not_found", detail: "Baseline run not found" }, 404);
    }
    if (parentRun.status === "completed" && (parentRun.inference?.missing !== 0 || parentRun.demo_mode !== config.demoMode)) {
      return c.json({ error: "incomplete_baseline", detail: "Start a fresh run with all buyers before comparing." }, 409);
    }
    if (parentRun.status !== "completed") {
      return c.json({ error: "run_not_ready", detail: "Wait for the baseline run to finish before re-testing" }, 409);
    }

    let body: Record<string, unknown>;
    try {
      body = (await c.req.json()) as Record<string, unknown>;
    } catch {
      return c.json({ error: "invalid_json", detail: "Request body must be valid JSON" }, 400);
    }

    const pitchFix = typeof body.pitch_fix === "string" ? body.pitch_fix.trim() : "";
    if (pitchFix.length < 4 || pitchFix.length > 320) {
      return c.json(
        { error: "validation_error", detail: "pitch_fix must be between 4 and 320 characters" },
        400,
      );
    }

    const rawPrice =
      typeof body.price_usd === "number" && body.price_usd > 0 ? body.price_usd : parentRun.reference_price_usd;
    const { run } = engine.launchRun({
      input: parentRun.raw_input,
      buyer_count: parentRun.buyer_count,
      price_usd: rawPrice,
      price_label:
        typeof body.price_label === "string" && body.price_label.trim()
          ? body.price_label.trim()
          : parentRun.price_label,
      preset_id: parentRun.preset_id,
      parent_run_id: parentRun.id,
      pitch_fix: pitchFix,
    });

    return c.json({ run }, 201);
  });

  app.get("/api/runs/:id", (c) => {
    const run = db.getRun(c.req.param("id"));
    if (!run) {
      return c.json({ error: "not_found", detail: "Run not found" }, 404);
    }
    return c.json({ run });
  });

  app.delete("/api/runs/:id", (c) => {
    const id = c.req.param("id");
    if (engine.isRunning(id)) {
      return c.json({ error: "run_active", detail: "Cannot delete a run while microVMs are active" }, 409);
    }
    const deleted = db.deleteRun(id);
    if (!deleted) {
      return c.json({ error: "not_found", detail: "Run not found" }, 404);
    }
    return c.json({ ok: true, deleted: id });
  });

  app.get("/api/runs/:id/events", (c) => {
    const runId = c.req.param("id");
    const initialRun = db.getRun(runId);
    if (!initialRun) {
      return c.json({ error: "not_found", detail: "Run not found" }, 404);
    }

    c.header("X-Accel-Buffering", "no");

    return streamSSE(c, async (stream) => {
      let seq = 0;
      const sendEvent = async (event: RunEvent) => {
        seq += 1;
        await stream.writeSSE({
          id: String(seq),
          event: event.type,
          data: JSON.stringify(event),
        });
      };

      await sendEvent({
        type: "snapshot",
        run_id: runId,
        ts: new Date().toISOString(),
        payload: {
          run: initialRun,
          active_vms: engine.activeSandboxCount,
        },
      });

      if (initialRun.status === "completed" || initialRun.status === "failed") {
        return;
      }

      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          clearInterval(heartbeat);
          unsubscribe();
          resolve();
        };

        const heartbeat = setInterval(() => {
          void stream.writeSSE({ event: "ping", data: "{}" }).catch(finish);
        }, 12_000);

        const unsubscribe = engine.subscribe(runId, (event) => {
          void sendEvent(event)
            .then(() => {
              if (event.type === "run_complete" || event.type === "run_error") {
                finish();
              }
            })
            .catch(finish);
        });

        stream.onAbort(finish);
      });
    });
  });

  app.post("/api/eval", async (c) => {
    let body: Record<string, unknown> = {};
    try {
      body = (await c.req.json()) as Record<string, unknown>;
    } catch {
      body = {};
    }

    const inputObj =
      body.input && typeof body.input === "object" ? (body.input as Record<string, unknown>) : body;
    const evalCase = String(inputObj.case ?? "personas");

    if (evalCase === "personas") {
      const segments = new Set(ALL_200_PERSONAS.map((p) => p.segment));
      const p100 = selectPersonasForScale(100);
      return c.json({
        ok: ALL_200_PERSONAS.length === 200 && p100.length === 100 && segments.size === 10,
        summary: `${ALL_200_PERSONAS.length} personas (100 default) across ${segments.size} segments`,
      });
    }

    if (evalCase === "url_classify") {
      const classified = classifyTargetInput(String(inputObj.text ?? "linear.app"));
      return c.json({
        ok: classified.kind === "url" && classified.targetUrl === "https://linear.app",
        summary: `${classified.kind}:${classified.targetUrl}`,
      });
    }

    if (evalCase === "pitch_price") {
      const classified = classifyTargetInput(
        String(inputObj.text ?? "AI personal chef that plans groceries & recipes for $29/mo"),
      );
      return c.json({
        ok: classified.kind === "pitch" && classified.referencePriceUsd === 29,
        summary: `${classified.kind}:$${classified.referencePriceUsd}`,
      });
    }

    if (evalCase === "ab_delta") {
      const fakeBuyers: BuyerResultRecord[] = BUYER_PERSONAS_100.map((p, idx) => ({
        id: `b_${idx}`,
        run_id: "r2",
        buyer_index: idx,
        persona_id: p.id,
        name: p.name,
        monogram: p.monogram,
        role: p.role,
        short_role: p.short_role,
        context: p.context,
        segment: p.segment,
        avatar_shape: p.avatar_shape,
        avatar_hue: p.avatar_hue,
        sandbox_id: null,
        status: "done",
        verdict: idx < 66 ? "buy" : "maybe",
        prev_verdict: idx < 44 ? "buy" : "pass",
        flipped_direction: idx >= 44 && idx < 66 ? "upgraded_to_buy" : "unchanged",
        wtp_usd: 45,
        prev_wtp_usd: 34,
        reaction: "Good",
        bullets: [],
        dealbreaker: "None",
        suggested_fix: "",
        vm_metrics: null,
        exec_ms: 40,
        infer_ms: 420,
        total_ms: 500,
        prompt_tokens: 180,
        completion_tokens: 68,
        error_message: null,
        finished_at: null,
      }));
      const lift = computeAbLift(
        { id: "r1", would_buy_pct: 44, would_buy_count: 44, avg_wtp_usd: 34 },
        fakeBuyers,
        "Add SOC-2 + 14-day free trial",
      );
      return c.json({
        ok: lift.delta_pts === 22 && lift.flipped_to_buy_ids.length === 22,
        summary: `${lift.baseline_would_buy_pct}% -> ${lift.new_would_buy_pct}% (+${lift.delta_pts} pts)`,
      });
    }

    if (evalCase === "semaphore") {
      const sem = new AsyncSemaphore(16);
      return c.json({
        ok: sem.maxPermits === 16 && sem.available === 16,
        summary: `semaphore max=${sem.maxPermits}`,
      });
    }

    return c.json({ ok: false, summary: `Unknown eval case: ${evalCase}` }, 400);
  });

  for (const [routePath, meta] of Object.entries(STATIC_FILES)) {
    app.get(routePath, (c) => {
      const fullPath = path.join(PUBLIC_DIR, meta.file);
      if (!fs.existsSync(fullPath)) {
        return c.text("Not found", 404);
      }
      if (meta.binary) {
        const bytes = fs.readFileSync(fullPath);
        c.header("Cache-Control", "public, max-age=86400");
        return c.body(bytes, 200, { "Content-Type": meta.contentType });
      }
      const text = fs.readFileSync(fullPath, "utf-8");
      return c.body(text, 200, { "Content-Type": meta.contentType });
    });
  }

  return app;
}

function validateRunInput(
  body: Record<string, unknown>,
): { ok: true; value: CreateRunInput } | { ok: false; error: string } {
  const presetId = typeof body.preset_id === "string" && body.preset_id.trim() ? body.preset_id.trim() : null;
  const preset = presetId ? PRESET_TARGETS.find((p) => p.id === presetId) : null;
  const rawInput =
    typeof body.input === "string" && body.input.trim()
      ? body.input.trim()
      : preset
        ? preset.input
        : "";

  if (!rawInput || rawInput.length < 3) {
    return { ok: false, error: "Enter a startup URL (e.g. linear.app) or a short product pitch" };
  }
  if (rawInput.length > 500) {
    return { ok: false, error: "Input must be 500 characters or fewer" };
  }

  let buyerCount: BuyerScale = DEFAULT_BUYER_COUNT;
  if (body.buyer_count !== undefined && body.buyer_count !== null && body.buyer_count !== "") {
    const parsedCount = Number(body.buyer_count);
    if (parsedCount !== 50 && parsedCount !== 100 && parsedCount !== 200) {
      return { ok: false, error: "buyer_count must be 50, 100, or 200" };
    }
    buyerCount = parsedCount;
  }

  let priceUsd: number | null = null;
  if (body.price_usd !== undefined && body.price_usd !== null && body.price_usd !== "") {
    const parsed = Number(body.price_usd);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 10_000) {
      return { ok: false, error: "price_usd must be a positive number under 10000" };
    }
    priceUsd = Math.round(parsed);
  }

  const priceLabel = typeof body.price_label === "string" && body.price_label.trim() ? body.price_label.trim() : null;
  const pitchFix = typeof body.pitch_fix === "string" && body.pitch_fix.trim() ? body.pitch_fix.trim() : null;
  const parentRunId =
    typeof body.parent_run_id === "string" && body.parent_run_id.trim() ? body.parent_run_id.trim() : null;

  return {
    ok: true,
    value: {
      input: rawInput,
      buyer_count: buyerCount,
      price_usd: priceUsd,
      price_label: priceLabel,
      preset_id: presetId,
      parent_run_id: parentRunId,
      pitch_fix: pitchFix,
    },
  };
}
