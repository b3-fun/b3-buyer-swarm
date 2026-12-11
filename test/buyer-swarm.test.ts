import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createApp } from "../src/app.ts";
import { B3IQError, estimateBuyerSwarmCostUsd, parseServerTiming } from "../src/b3iq.ts";
import { loadConfig } from "../src/config.ts";
import { BuyerSwarmDB } from "../src/db.ts";
import { DemoB3IQClient } from "../src/demo.ts";
import { BUYER_COUNT, BUYER_PERSONAS, FORK_BATCH_COUNT, FORK_BATCH_SIZE, PRESET_TARGETS } from "../src/personas.ts";
import {
  AsyncSemaphore,
  BuyerSwarmEngine,
  classifyTargetInput,
  cleanHumanCopy,
  computeAbLift,
  parseBuyerJson,
  summarizeScrapedMarkdown,
} from "../src/swarm.ts";
import type { BuyerResultRecord, RunEvent } from "../src/types.ts";

describe("Buyer Swarm personas & presets", () => {
  test("defines exactly 24 unique personas balanced across 6 market segments", () => {
    assert.equal(BUYER_PERSONAS.length, 24);
    assert.equal(BUYER_COUNT, 24);
    assert.equal(FORK_BATCH_COUNT * FORK_BATCH_SIZE, 24);

    const ids = new Set(BUYER_PERSONAS.map((p) => p.id));
    assert.equal(ids.size, 24, "every persona id must be unique");

    const segmentCounts = new Map<string, number>();
    for (let i = 0; i < BUYER_PERSONAS.length; i += 1) {
      const p = BUYER_PERSONAS[i];
      assert.equal(p.index, i, `persona ${p.id} index must match array index`);
      assert.ok(p.budget_monthly_usd > 0);
      assert.ok(p.price_sensitivity > 0 && p.price_sensitivity < 1);
      assert.ok(p.priorities.length >= 2);
      assert.ok(p.red_flags.length >= 2);
      segmentCounts.set(p.segment, (segmentCounts.get(p.segment) ?? 0) + 1);
    }

    assert.equal(segmentCounts.size, 6);
    for (const [seg, count] of segmentCounts.entries()) {
      assert.equal(count, 4, `segment ${seg} should have 4 personas`);
    }
  });

  test("includes startup URL and pitch presets", () => {
    assert.ok(PRESET_TARGETS.length >= 4);
    assert.ok(PRESET_TARGETS.some((p) => p.kind === "url" && p.input === "linear.app"));
    assert.ok(PRESET_TARGETS.some((p) => p.kind === "pitch" && p.reference_price_usd === 29));
  });
});

describe("Input classification, scraping & parser hygiene", () => {
  test("classifies bare domains and full URLs accurately", () => {
    const bare = classifyTargetInput("linear.app");
    assert.equal(bare.kind, "url");
    assert.equal(bare.targetUrl, "https://linear.app");
    assert.equal(bare.domain, "linear.app");

    const full = classifyTargetInput("https://stripe.com/pricing");
    assert.equal(full.kind, "url");
    assert.equal(full.targetUrl, "https://stripe.com/pricing");
    assert.equal(full.domain, "stripe.com");
  });

  test("classifies 1-sentence pitches and extracts monthly pricing", () => {
    const pitch = classifyTargetInput("AI personal chef that plans groceries & recipes for $29/mo");
    assert.equal(pitch.kind, "pitch");
    assert.equal(pitch.targetUrl, null);
    assert.equal(pitch.referencePriceUsd, 29);
    assert.equal(pitch.priceLabel, "$29/mo");

    const override = classifyTargetInput("AI legal reviewer for startups", 99);
    assert.equal(override.referencePriceUsd, 99);
    assert.equal(override.priceLabel, "$99/mo");
  });

  test("summarizes scraped markdown and detects pricing", () => {
    const ctx = summarizeScrapedMarkdown(
      "https://linear.app",
      "linear.app",
      "Linear",
      "# Plan and build products\nIssue tracking for modern teams. Basic plan starts at $10/user/mo.",
      310,
    );
    assert.equal(ctx.domain, "linear.app");
    assert.equal(ctx.headline, "Plan and build products");
    assert.equal(ctx.detected_price_usd, 10);
    assert.equal(ctx.detected_price, "$10/user/mo");
  });

  test("strips AI clichés and clamps gut reactions to <= 16 words", () => {
    const cleaned = cleanHumanCopy(
      "This is a seamless game-changer that will leverage cutting-edge tech to streamline workflows for every single enterprise team today forever and always.",
      16,
    );
    assert.ok(!/game-changer/i.test(cleaned));
    assert.ok(!/seamless/i.test(cleaned));
    assert.ok(cleaned.split(/\s+/).length <= 16);
  });

  test("parses compact JSON and recovers partial truncated JSON cleanly", () => {
    const persona = BUYER_PERSONAS[0];
    const ok = parseBuyerJson(
      '{"v":"buy","w":79,"r":"Fast triage without Jira bloat.","b":["Clean GitHub sync","Fast UI","Clear tiers"],"d":"None","f":"Add SOC-2 link"}',
      persona,
      20,
    );
    assert.equal(ok.verdict, "buy");
    assert.equal(ok.wtp_usd, 79);
    assert.equal(ok.bullets.length, 3);

    const truncated = parseBuyerJson(
      '{"v":"pass","w":15,"r":"No SOC-2 proof means instant security veto.","d":"No SOC-2"',
      persona,
      49,
    );
    assert.equal(truncated.verdict, "pass");
    assert.equal(truncated.wtp_usd, 15);
    assert.equal(truncated.dealbreaker, "No SOC-2");
    assert.equal(truncated.bullets.length, 3);
  });

  test("parses Server-Timing header and estimates cost accurately", () => {
    const phases = parseServerTiming("snapshot;dur=19.4, cow_clone;dur=44.2, vm_resume;dur=51.8");
    assert.equal(phases.length, 3);
    assert.equal(phases[1].name, "cow_clone");
    assert.equal(phases[1].dur_ms, 44.2);

    const cost = estimateBuyerSwarmCostUsd({
      promptTokens: 6000,
      completionTokens: 2400,
      vmSeconds: 125,
      scrapedUrl: true,
    });
    assert.ok(cost > 0 && cost < 0.02);
  });
});

describe("AsyncSemaphore concurrency cap", () => {
  test("never exceeds 16 concurrent permits across 24 tasks", async () => {
    const sem = new AsyncSemaphore(16);
    let inFlight = 0;
    let maxInFlight = 0;

    await Promise.all(
      Array.from({ length: 24 }, async () => {
        await sem.acquire();
        try {
          inFlight += 1;
          if (inFlight > maxInFlight) maxInFlight = inFlight;
          await new Promise((r) => setTimeout(r, 15));
        } finally {
          inFlight -= 1;
          sem.release();
        }
      }),
    );

    assert.equal(maxInFlight, 16);
    assert.equal(sem.available, 16);
  });
});

describe("A/B Conversion Lift computation", () => {
  test("computes conversion point lift, WTP delta, and flipped buyer IDs", () => {
    const newBuyers: BuyerResultRecord[] = BUYER_PERSONAS.map((p, idx) => ({
      id: `b_${idx}`,
      run_id: "run_2",
      buyer_index: idx,
      persona_id: p.id,
      name: p.name,
      monogram: p.monogram,
      role: p.role,
      context: p.context,
      segment: p.segment,
      avatar_shape: p.avatar_shape,
      avatar_hue: p.avatar_hue,
      sandbox_id: `sbx_${idx}`,
      status: "done",
      verdict: idx < 19 ? "buy" : idx < 22 ? "maybe" : "pass",
      prev_verdict: idx < 11 ? "buy" : idx < 16 ? "maybe" : "pass",
      flipped_direction: idx >= 11 && idx < 19 ? "upgraded_to_buy" : idx >= 19 && idx < 22 ? "upgraded_to_maybe" : "unchanged",
      wtp_usd: 45,
      prev_wtp_usd: 34,
      reaction: "Looks solid.",
      bullets: ["Reason 1", "Reason 2", "Reason 3"],
      dealbreaker: "None",
      suggested_fix: "None",
      vm_metrics: null,
      exec_ms: 40,
      infer_ms: 450,
      total_ms: 500,
      prompt_tokens: 180,
      completion_tokens: 75,
      error_message: null,
      finished_at: new Date().toISOString(),
    }));

    const lift = computeAbLift(
      { id: "run_1", would_buy_pct: 46, would_buy_count: 11, avg_wtp_usd: 34 },
      newBuyers,
      "Add SOC-2 badge and 14-day free trial",
    );

    assert.equal(lift.baseline_would_buy_pct, 46);
    assert.equal(lift.new_would_buy_pct, 79);
    assert.equal(lift.delta_pts, 33);
    assert.equal(lift.wtp_delta_usd, 11);
    assert.equal(lift.flipped_to_buy_ids.length, 8);
    assert.equal(lift.upgraded_to_maybe_ids.length, 3);
    assert.equal(lift.regressed_ids.length, 0);
  });
});

describe("End-to-end 24-buyer swarm engine, SSE events, cleanup & HTTP API", () => {
  test("spawns 25 VMs (1+3x8), enforces <=16 infer concurrency, cleans 25/25, and computes A/B lift", async () => {
    const db = new BuyerSwarmDB(":memory:");
    const config = loadConfig({ DEMO_MODE: "1", INFER_CONCURRENCY: "16" });
    const client = new DemoB3IQClient({ fast: true });
    const engine = new BuyerSwarmEngine(config, db, client);

    const events: RunEvent[] = [];
    const { run, completion } = engine.launchRun({ input: "linear.app", preset_id: "linear", price_usd: 10 });
    const unsub = engine.subscribe(run.id, (ev) => events.push(ev));

    const finished = await completion;
    unsub();

    assert.equal(finished.status, "completed");
    assert.equal(finished.buyers.length, 24);
    assert.equal(finished.sandboxes_total, 25);
    assert.equal(finished.sandboxes_cleaned, 25);
    assert.equal(finished.fork_batches.length, 3);
    assert.equal(client.activeSandboxes.size, 0, "all 25 sandboxes must be cleaned up");
    assert.ok(client.maxConcurrentInfer <= 16, `peak infer concurrency ${client.maxConcurrentInfer} exceeded 16`);
    assert.ok(finished.scraped_context?.domain === "linear.app");
    assert.ok(finished.recommended_fix && finished.recommended_fix.length > 8);

    const eventTypes = events.map((e) => e.type);
    assert.ok(eventTypes.includes("scrape_done"));
    assert.ok(eventTypes.includes("parent_booted"));
    assert.ok(eventTypes.includes("fork_complete"));
    assert.equal(eventTypes.filter((t) => t === "buyer_done").length, 24);
    assert.ok(eventTypes.includes("synthesis_done"));
    assert.ok(eventTypes.includes("cleanup_done"));
    assert.ok(eventTypes.includes("run_complete"));

    // Now test A/B Fix Re-Test via HTTP API
    const app = createApp({ config, db, engine });
    const healthRes = await app.request("/healthz");
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { ok: boolean; infer_concurrency: number; total_runs: number };
    assert.equal(health.ok, true);
    assert.equal(health.infer_concurrency, 16);
    assert.equal(health.total_runs, 1);

    const retestRes = await app.request(`/api/runs/${finished.id}/retest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pitch_fix: "Add SOC-2 Type II badge, 14-day free trial, and $15/mo solo plan" }),
    });
    assert.equal(retestRes.status, 201);
    const { run: retestStarted } = (await retestRes.json()) as { run: { id: string } };
    const retestDone = await engine.waitForRun(retestStarted.id);

    assert.ok(retestDone);
    assert.equal(retestDone.status, "completed");
    assert.equal(retestDone.parent_run_id, finished.id);
    assert.equal(retestDone.sandboxes_total, 25);
    assert.equal(retestDone.sandboxes_cleaned, 25);
    assert.equal(client.activeSandboxes.size, 0);
    assert.ok(retestDone.ab_lift);
    assert.ok(retestDone.ab_lift.delta_pts > 0, `expected positive lift, got ${retestDone.ab_lift.delta_pts}`);
    assert.ok(retestDone.ab_lift.flipped_to_buy_ids.length > 0);

    // Check SSE stream returns snapshot for completed run cleanly
    const sseRes = await app.request(`/api/runs/${retestDone.id}/events`);
    assert.equal(sseRes.status, 200);
    const sseBody = await sseRes.text();
    assert.ok(sseBody.includes("event: snapshot"));
    assert.ok(sseBody.includes(retestDone.id));

    // Check /api/eval cases
    for (const c of ["personas", "url_classify", "pitch_price", "ab_delta", "semaphore"]) {
      const evRes = await app.request("/api/eval", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ input: { case: c } }),
      });
      assert.equal(evRes.status, 200);
      const evJson = (await evRes.json()) as { ok: boolean };
      assert.equal(evJson.ok, true, `eval case ${c} failed`);
    }

    // Check static root serves HTML
    const htmlRes = await app.request("/");
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes("Buyer Swarm"));

    db.close();
  });

  test("cleans up partial fork batches with zero leaked VMs and recovers via adaptive wave on 429", async () => {
    const db = new BuyerSwarmDB(":memory:");
    const config = loadConfig({ DEMO_MODE: "1" });
    const baseClient = new DemoB3IQClient({ fast: true });
    const origFork = baseClient.forkSandbox.bind(baseClient);
    let forkCalls = 0;
    baseClient.forkSandbox = async (sandboxId, count, metadata) => {
      forkCalls += 1;
      if (count === 8 && forkCalls >= 3) {
        throw new B3IQError(
          429,
          "concurrency_limited",
          "This organization already has 38 sandboxes running or paused; 8 forks would pass the limit of 40",
        );
      }
      return origFork(sandboxId, count, metadata);
    };
    const engine = new BuyerSwarmEngine(config, db, baseClient);

    const { completion } = engine.launchRun({ input: "AI personal chef for $29/mo" });
    const recovered = await completion;

    assert.equal(recovered.status, "completed");
    assert.equal(recovered.execution_mode, "wave");
    assert.equal(recovered.buyers.filter((b) => b.status === "done").length, 24);
    assert.equal(baseClient.activeSandboxes.size, 0, "zero sandboxes may leak after partial 429 recovery");
    db.close();
  });

  test("cleans up parent sandbox in finally block when fork fails unexpectedly", async () => {
    const db = new BuyerSwarmDB(":memory:");
    const config = loadConfig({ DEMO_MODE: "1" });
    const baseClient = new DemoB3IQClient({ fast: true });
    baseClient.forkSandbox = async () => {
      throw new B3IQError(500, "internal_error", "simulated fork failure");
    };
    const engine = new BuyerSwarmEngine(config, db, baseClient);

    const { completion } = engine.launchRun({ input: "AI personal chef for $29/mo" });
    const failed = await completion;

    assert.equal(failed.status, "failed");
    assert.equal(baseClient.activeSandboxes.size, 0, "parent sandbox must be cleaned on failure");
    db.close();
  });
});
