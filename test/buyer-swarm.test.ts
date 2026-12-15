import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, test } from "node:test";
import { createApp } from "../src/app.ts";
import { B3IQError, HttpB3IQClient, estimateBuyerSwarmCostUsd, parseServerTiming } from "../src/b3iq.ts";
import { loadConfig } from "../src/config.ts";
import { BuyerSwarmDB } from "../src/db.ts";
import { DemoB3IQClient } from "../src/demo.ts";
import {
  ALL_200_PERSONAS,
  BUYER_PERSONAS_100,
  DEFAULT_BUYER_COUNT,
  FORK_WAVE_SIZE,
  MAX_CONCURRENT_WAVES,
  PRESET_TARGETS,
  SEGMENT_ORDER,
  selectPersonasForScale,
} from "../src/personas.ts";
import {
  AsyncSemaphore,
  BuyerSwarmEngine,
  classifyTargetInput,
  cleanHumanCopy,
  computeAbLift,
  computeSegmentStats,
  parseBuyerJson,
  summarizeScrapedMarkdown,
} from "../src/swarm.ts";
import type { BuyerResultRecord, RunEvent } from "../src/types.ts";

describe("200 Buyer Personas across 10 Market Segments", () => {
  test("defines 200 unique personas evenly balanced across 10 segments for 50/100/200 scales", () => {
    assert.equal(DEFAULT_BUYER_COUNT, 100);
    assert.equal(FORK_WAVE_SIZE, 10);
    assert.equal(MAX_CONCURRENT_WAVES, 2);
    assert.equal(SEGMENT_ORDER.length, 10);
    assert.equal(ALL_200_PERSONAS.length, 200);

    const uniqueIds = new Set(ALL_200_PERSONAS.map((p) => p.id));
    const uniqueNames = new Set(ALL_200_PERSONAS.map((p) => p.name));
    assert.equal(uniqueIds.size, 200, "every persona id must be unique");
    assert.equal(uniqueNames.size, 200, "every persona name must be unique");

    for (const scale of [50, 100, 200] as const) {
      const selected = selectPersonasForScale(scale);
      assert.equal(selected.length, scale);
      const counts = new Map<string, number>();
      selected.forEach((p, idx) => {
        assert.equal(p.index, idx);
        assert.ok(p.short_role.length >= 2);
        counts.set(p.segment, (counts.get(p.segment) ?? 0) + 1);
      });
      assert.equal(counts.size, 10);
      for (const [seg, cnt] of counts.entries()) {
        assert.equal(cnt, scale / 10, `scale ${scale} segment ${seg} must have ${scale / 10} personas`);
      }
    }
  });

  test("includes startup URL and pitch presets", () => {
    assert.ok(PRESET_TARGETS.length >= 4);
    assert.ok(PRESET_TARGETS.some((p) => p.kind === "url" && p.input === "linear.app"));
    assert.ok(PRESET_TARGETS.some((p) => p.kind === "pitch" && p.reference_price_usd === 29));
  });
});

describe("Input classification, scraping & parser hygiene", () => {
  test("classifies bare domains, full URLs, and 1-sentence pitches accurately", () => {
    const bare = classifyTargetInput("linear.app");
    assert.equal(bare.kind, "url");
    assert.equal(bare.targetUrl, "https://linear.app");
    assert.equal(bare.domain, "linear.app");

    const full = classifyTargetInput("https://stripe.com/pricing");
    assert.equal(full.kind, "url");
    assert.equal(full.domain, "stripe.com");

    const pitch = classifyTargetInput("AI personal chef that plans groceries & recipes for $29/mo");
    assert.equal(pitch.kind, "pitch");
    assert.equal(pitch.referencePriceUsd, 29);
    assert.equal(pitch.priceLabel, "$29/mo");
  });

  test("summarizes scraped markdown and detects pricing", () => {
    const ctx = summarizeScrapedMarkdown(
      "https://linear.app",
      "linear.app",
      "Linear",
      "# Plan and build products\nIssue tracking for modern teams. Basic plan starts at $10/user/mo.",
      210,
    );
    assert.equal(ctx.domain, "linear.app");
    assert.equal(ctx.detected_price_usd, 10);
    assert.equal(ctx.detected_price, "$10/user/mo");
  });

  test("strips AI clichés, parses compact JSON, and recovers truncated JSON", () => {
    const cleaned = cleanHumanCopy(
      "This is a seamless game-changer that will leverage cutting-edge tech to streamline workflows for every single team forever.",
      14,
    );
    assert.ok(!/game-changer/i.test(cleaned));
    assert.ok(!/seamless/i.test(cleaned));
    assert.ok(cleaned.split(/\s+/).length <= 14);

    const ok = parseBuyerJson(
      '{"v":"buy","w":79,"r":"Fast triage without Jira bloat.","b":["Clean GitHub sync","Fast UI","Clear tiers"],"d":"None","f":"Add SOC-2 link"}',
    );
    assert.equal(ok.verdict, "buy");
    assert.equal(ok.wtp_usd, 79);

    const truncated = parseBuyerJson(
      '{"v":"pass","w":15,"r":"No SOC-2 proof means instant security veto.","d":"No SOC-2"',
    );
    assert.equal(truncated.verdict, "pass");
    assert.equal(truncated.dealbreaker, "No SOC-2");
    assert.deepEqual(truncated.bullets, []);
    for (const bad of ["", '{"r":"reaction only"', '{"v":"yes"}', '{"v":"invalid","w":5,"r":"fine"}']) {
      assert.throws(() => parseBuyerJson(bad), /Model response/);
    }
  });

  test("parses Server-Timing and estimates 100-buyer cost under $0.02", () => {
    const phases = parseServerTiming("pause;dur=0.3, copy;dur=79.5, start;dur=64.2, total;dur=144.8");
    assert.equal(phases.length, 4);
    assert.equal(phases[3].dur_ms, 144.8);

    const cost = estimateBuyerSwarmCostUsd({
      promptTokens: 25_000,
      completionTokens: 8_000,
      vmSeconds: 50,
      scrapedUrl: true,
    });
    assert.ok(cost > 0 && cost < 0.015);
  });
});

describe("AsyncSemaphore concurrency cap", () => {
  test("never exceeds 16 concurrent permits across 100 tasks", async () => {
    const sem = new AsyncSemaphore(16);
    let inFlight = 0;
    let maxInFlight = 0;

    await Promise.all(
      Array.from({ length: 100 }, async () => {
        await sem.acquire();
        try {
          inFlight += 1;
          if (inFlight > maxInFlight) maxInFlight = inFlight;
          await new Promise((r) => setTimeout(r, 4));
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

describe("10-Segment PMF & A/B Conversion Lift across 100 buyers", () => {
  test("computes 10-segment PMF rollups and 100-buyer A/B lift accurately", () => {
    const buyers: BuyerResultRecord[] = BUYER_PERSONAS_100.map((p, idx) => ({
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
      sandbox_id: `sbx_${idx}`,
      status: "done",
      verdict: idx < 66 ? "buy" : idx < 84 ? "maybe" : "pass",
      prev_verdict: idx < 44 ? "buy" : idx < 64 ? "maybe" : "pass",
      flipped_direction: idx >= 44 && idx < 66 ? "upgraded_to_buy" : "unchanged",
      wtp_usd: 45,
      prev_wtp_usd: 34,
      reaction: "Looks solid.",
      bullets: ["Reason 1", "Reason 2", "Reason 3"],
      dealbreaker: "None",
      suggested_fix: "None",
      vm_metrics: null,
      exec_ms: 35,
      infer_ms: 320,
      total_ms: 400,
      prompt_tokens: 185,
      completion_tokens: 68,
      error_message: null,
      finished_at: new Date().toISOString(),
    }));

    const segStats = computeSegmentStats(buyers);
    assert.equal(segStats.length, 10);
    assert.equal(segStats[0].buy_pct, 100);
    assert.equal(segStats[9].buy_pct, 0);

    const lift = computeAbLift(
      { id: "r1", would_buy_pct: 44, would_buy_count: 44, avg_wtp_usd: 34 },
      buyers,
      "Add SOC-2 + free trial",
    );
    assert.equal(lift.delta_pts, 22);
    assert.equal(lift.wtp_delta_usd, 11);
    assert.equal(lift.flipped_to_buy_ids.length, 22);
  });
});

describe("Pipelined 100-VM & 200-VM Firecracker Engine, SSE & HTTP API", () => {
  test("runs 100 buyers across 101 VMs (<=21 peak active, <=16 infer), cleans 101/101, and runs A/B re-test", async () => {
    const db = new BuyerSwarmDB(":memory:");
    const config = loadConfig({ DEMO_MODE: "1", INFER_CONCURRENCY: "16" });
    const client = new DemoB3IQClient({ fast: true });
    const engine = new BuyerSwarmEngine(config, db, client);

    const events: RunEvent[] = [];
    const { run, completion } = engine.launchRun({ input: "linear.app", preset_id: "linear", buyer_count: 100, price_usd: 10 });
    const unsub = engine.subscribe(run.id, (ev) => events.push(ev));

    const finished = await completion;
    unsub();

    assert.equal(finished.status, "completed");
    assert.equal(finished.buyer_count, 100);
    assert.equal(finished.buyers.length, 100);
    assert.equal(finished.sandboxes_total, 101);
    assert.equal(finished.sandboxes_cleaned, 101);
    assert.ok(finished.peak_concurrent_vms <= 21, `peak VMs ${finished.peak_concurrent_vms} exceeded 21`);
    assert.ok(client.peakActiveSandboxes <= 21, `client peak VMs ${client.peakActiveSandboxes} exceeded 21`);
    assert.equal(client.activeSandboxes.size, 0, "all 101 sandboxes must be cleaned");
    assert.ok(client.maxConcurrentInfer <= 16, `peak infer ${client.maxConcurrentInfer} exceeded 16`);
    assert.equal(finished.fork_batches.length, 10);
    assert.equal(finished.segment_stats.length, 10);

    const types = events.map((e) => e.type);
    assert.equal(types.filter((t) => t === "wave_forked").length, 10);
    assert.equal(types.filter((t) => t === "buyer_done").length, 100);
    assert.ok(types.includes("run_complete"));

    // Verify HTTP API + A/B 100-buyer re-test
    const app = createApp({ config, db, engine });
    const health = (await (await app.request("/healthz")).json()) as { ok: boolean; default_buyer_count: number };
    assert.equal(health.ok, true);
    assert.equal(health.default_buyer_count, 100);

    const retestRes = await app.request(`/api/runs/${finished.id}/retest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pitch_fix: "Add SOC-2 Type II + SAML SSO, 14-day free trial, and free guest seats" }),
    });
    assert.equal(retestRes.status, 201);
    const { run: retestRun } = (await retestRes.json()) as { run: { id: string } };
    const retestDone = await engine.waitForRun(retestRun.id);

    assert.ok(retestDone);
    assert.equal(retestDone.status, "completed");
    assert.equal(retestDone.buyer_count, 100);
    assert.equal(retestDone.sandboxes_total, 101);
    assert.equal(retestDone.sandboxes_cleaned, 101);
    assert.equal(client.activeSandboxes.size, 0);
    assert.ok(retestDone.ab_lift && retestDone.ab_lift.delta_pts > 0);
    assert.ok(retestDone.ab_lift.flipped_to_buy_ids.length >= 10);

    // Verify /api/eval cases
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

    db.close();
  });

  test("runs 200-buyer Mega mode across 201 VMs keeping peak concurrency <= 21 and 0 leaks", async () => {
    const db = new BuyerSwarmDB(":memory:");
    const config = loadConfig({ DEMO_MODE: "1", INFER_CONCURRENCY: "16" });
    const client = new DemoB3IQClient({ fast: true });
    const engine = new BuyerSwarmEngine(config, db, client);

    const { completion } = engine.launchRun({ input: "AI personal chef for $29/mo", buyer_count: 200 });
    const mega = await completion;

    assert.equal(mega.status, "completed");
    assert.equal(mega.buyer_count, 200);
    assert.equal(mega.buyers.length, 200);
    assert.equal(mega.sandboxes_total, 201);
    assert.equal(mega.sandboxes_cleaned, 201);
    assert.equal(mega.fork_batches.length, 20);
    assert.ok(client.peakActiveSandboxes <= 21);
    assert.equal(client.activeSandboxes.size, 0);
    db.close();
  });

  test("splits fork chunks cleanly on transient 429 with zero leaked VMs", async () => {
    const db = new BuyerSwarmDB(":memory:");
    const config = loadConfig({ DEMO_MODE: "1" });
    const client = new DemoB3IQClient({ fast: true });
    const origFork = client.forkSandbox.bind(client);
    let hit429Once = false;
    client.forkSandbox = async (sandboxId, count, metadata) => {
      if (count === 10 && !hit429Once) {
        hit429Once = true;
        throw new B3IQError({ status: 429, code: "concurrency_limited", detail: "temporary 429 on 10-VM fork" });
      }
      return origFork(sandboxId, count, metadata);
    };
    const engine = new BuyerSwarmEngine(config, db, client);

    const { completion } = engine.launchRun({ input: "AI bookkeeper for $149/mo", buyer_count: 50 });
    const done = await completion;

    assert.equal(done.status, "completed");
    assert.equal(done.sandboxes_total, 51);
    assert.equal(done.sandboxes_cleaned, 51);
    assert.equal(client.activeSandboxes.size, 0);
    db.close();
  });

  for (const [buyers, others] of [[50, 0], [100, 0], [50, 3]] as const) {
    test(`fits ${buyers} buyers into an account limit of 10 sandboxes with ${others} already running`, async () => {
      const db = new BuyerSwarmDB(":memory:");
      const config = loadConfig({ DEMO_MODE: "1", INFER_CONCURRENCY: "16" });
      const client = new DemoB3IQClient({ fast: true });
      const origFork = client.forkSandbox.bind(client);
      let refused = 0;
      client.forkSandbox = async (sandboxId, count, metadata) => {
        const current = client.activeSandboxes.size + others;
        if (current + count > 10) {
          refused += 1;
          throw new B3IQError({
            status: 429,
            code: "concurrency_limited",
            detail: `The organization already has ${current} sandboxes; the limit is 10`,
            problem: { limit: { id: "sandboxes.concurrent", limit: 10, unit: "sandboxes", current } },
          });
        }
        return origFork(sandboxId, count, metadata);
      };
      const engine = new BuyerSwarmEngine(config, db, client);
      const events: RunEvent[] = [];
      const { run, completion } = engine.launchRun({ input: "AI bookkeeper for $149/mo", buyer_count: buyers });
      engine.subscribe(run.id, (ev) => events.push(ev));
      const done = await completion;

      assert.equal(done.status, "completed");
      assert.equal(done.buyers.filter((b) => b.status === "done").length, buyers);
      assert.equal(new Set(done.buyers.map((b) => b.sandbox_id)).size, buyers, "each buyer has its own VM");
      assert.equal(done.sandboxes_total, buyers + 1);
      assert.equal(done.sandboxes_cleaned, buyers + 1);
      assert.ok(client.peakActiveSandboxes + others <= 10, `peak ${client.peakActiveSandboxes} + ${others} exceeded 10`);
      assert.equal(client.activeSandboxes.size, 0);
      assert.ok(refused <= 2, `${refused} refused forks: the app should learn the limit from the first`);
      const waves = events.filter((e) => e.type === "wave_forked").map((e) => e.payload as { wave: number; total_waves: number });
      assert.equal(waves.at(-1)?.wave, waves.at(-1)?.total_waves);
      db.close();
    });
  }
});

describe("loadConfig", () => {
  test("model: b3iq/default by default, B3OS_MODEL as the fallback, B3IQ_MODEL wins", () => {
    assert.equal(loadConfig({}, []).model, "b3iq/default");
    assert.equal(loadConfig({ B3OS_MODEL: "b3os/legacy-model" }, []).model, "b3os/legacy-model");
    assert.equal(loadConfig({ B3IQ_MODEL: "b3iq/qwen3.5-9b", B3OS_MODEL: "b3os/legacy-model" }, []).model, "b3iq/qwen3.5-9b");
    assert.equal(loadConfig({ B3IQ_MODEL: "   ", B3OS_MODEL: "b3os/legacy-model" }, []).model, "b3os/legacy-model");
  });
});

test("b3iq.yaml grants the node ID and sets the public default", () => {
  const manifest = fs.readFileSync(new URL("../b3iq.yaml", import.meta.url), "utf8");
  const model = loadConfig({}, []).model;
  // The top-level infer: block, up to the next top-level key; the app may declare more models than its default.
  const infer = /^infer:\n((?:[ \t]+.*\n|\n)*)/m.exec(manifest)?.[1] ?? "";
  const declared = [...infer.matchAll(/^\s+-\s+id:\s*(\S+)\s*$/gm)].map((m) => m[1]);
  const env = [...manifest.matchAll(/^\s+B3IQ_MODEL:\s*(\S+)\s*$/gm)].map((m) => m[1]);
  const grants = [...manifest.matchAll(/^\s+-\s+model\/(\S+)\s*$/gm)].map((m) => m[1]);
  assert.ok(declared.includes("b3os/default"), "missing node model declaration");
  assert.ok(env.includes(model), `services[].env.B3IQ_MODEL ${JSON.stringify(env)} lacks ${model}`);
  assert.ok(grants.includes("b3os/default"), "missing node model grant");
});

test("retry only the default model's precise unavailable code once, within the original deadline", async () => {
  const replies: Response[] = [];
  const sent: RequestInit[] = [];
  const models = () => sent.map((init) => JSON.parse(String(init.body)).model);
  const client = new HttpB3IQClient(loadConfig({}), {
    nodeUrl: "https://test.invalid",
    maxRetries: 0,
    fetch: async (_url, init) => {
      sent.push(init ?? {});
      return replies.shift() ?? assert.fail("unexpected retry");
    },
  });
  const chat = (model = "b3iq/default", signal?: AbortSignal) =>
    client.chatCompletion({ model, messages: [{ role: "user", content: "hello" }], temperature: 0, signal });
  const ok = () => Response.json({ choices: [{ message: { content: "hello" } }] });
  // The API's two error shapes: an RFC 9457 problem, and the OpenAI error object on the OpenAI-compatible routes.
  const unavailable = { status: 404, code: "model_not_available", detail: "Unknown model" };
  replies.push(ok());
  assert.equal((await chat()).wire_model, "b3iq/default");
  assert.deepEqual(models(), ["b3iq/default"]);

  for (const body of [unavailable, { error: unavailable }]) {
    sent.length = 0;
    replies.push(Response.json(body, { status: 404 }), ok());
    const result = await chat();
    assert.equal(result.wire_model, "b3os/default");
    assert.equal(result.model, "b3os/default");
    assert.deepEqual(models(), ["b3iq/default", "b3os/default"]);
    assert.deepEqual(sent[1].body, String(sent[0].body).replace("b3iq/default", "b3os/default"));
  }

  for (const [status, body, model] of [
    [401, unavailable, "b3iq/default"],
    [429, unavailable, "b3iq/default"],
    [503, unavailable, "b3iq/default"],
    [404, { type: "model_not_available" }, "b3iq/default"],
    [404, { code: "unknown_route" }, "b3iq/default"],
    [404, unavailable, "b3iq/custom"],
    [404, unavailable, "b3os/default"],
  ] as const) {
    sent.length = 0;
    replies.push(Response.json(body, { status }));
    await assert.rejects(chat(model), { status });
    assert.deepEqual(models(), [model]);
  }
  sent.length = 0;
  replies.push(Response.json(unavailable, { status: 404 }), Response.json(unavailable, { status: 404 }));
  await assert.rejects(chat(), { status: 404, code: "model_not_available" });
  assert.deepEqual(models(), ["b3iq/default", "b3os/default"]);

  sent.length = 0;
  const controller = new AbortController();
  replies.push(Response.json(unavailable, { status: 404 }));
  const pending = chat("b3iq/default", controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.deepEqual(models(), ["b3iq/default"]);
});

test("verification survives replay, excludes missing votes and prevents partial comparisons", async () => {
  for (const mode of ["direct", "compatibility", "demo", "partial", "outage", "summary", "scrape"] as const) {
    const db = new BuyerSwarmDB(":memory:");
    const config = loadConfig({ DEMO_MODE: mode === "demo" ? "1" : "0" });
    const client = new DemoB3IQClient({ fast: true });
    let calls = 0;
    client.visionScrape = async () => { throw new Error("unavailable"); };
    client.chatCompletion = async (params) => {
      const summary = params.messages[1].content.includes("SYNTHESIS_TASK");
      calls++;
      if (mode === "outage" || (mode === "partial" && calls === 1) || (mode === "summary" && summary)) {
        throw new B3IQError({ status: 404, code: "model_not_available", detail: "Unknown model" });
      }
      return {
        content: summary
          ? '{"top_hook":"Daily reports","top_dealbreaker":"No trial","recommended_fix":"Add a trial"}'
          : mode === "partial" && calls === 2 ? "invalid result" : '{"v":"buy","w":8,"r":"I need this."}',
        duration_ms: 1, model: "test-model",
        wire_model: mode === "compatibility" ? "b3os/default" : params.model,
        prompt_tokens: null, completion_tokens: null,
      };
    };
    const engine = new BuyerSwarmEngine(config, db, client);
    const app = createApp({ config, db, engine });
    const { completion } = engine.launchRun({ input: mode === "scrape" ? "example.com" : "Weekly reports for small teams", buyer_count: 50 });
    const done = await completion;
    const { run } = await (await app.request(`/api/runs/${done.id}`)).json() as { run: typeof done };
    const missing = mode === "outage" ? 50 : mode === "partial" ? 2 : 0;
    assert.equal(run.status, mode === "outage" ? "failed" : "completed");
    assert.equal(run.inference?.verified, mode === "direct" || mode === "compatibility");
    assert.equal(run.inference?.alias_fallbacks, mode === "compatibility" ? 51 : 0);
    assert.equal(run.inference?.missing, missing);
    assert.equal(run.would_buy_count, 50 - missing);
    assert.equal(run.would_buy_pct, missing === 50 ? 0 : 100);
    assert.equal(run.buyers.filter((b) => b.status === "error" && !b.verdict && b.error_message).length, missing);
    assert.equal(run.prompt_tokens + run.completion_tokens, 0);
    assert.equal(run.sandboxes_cleaned, 51);
    assert.equal(client.activeSandboxes.size, 0);
    if (mode === "summary") assert.equal(run.inference?.summary, "local");
    if (mode === "scrape") assert.equal(run.inference?.brief, "unavailable");
    if (mode === "outage") {
      assert.equal(run.top_hook, null);
      assert.equal(calls, 50);
    }
    if (missing) {
      const retest = await app.request(`/api/runs/${run.id}/retest`, {
        method: "POST", body: JSON.stringify({ pitch_fix: "Add a trial" }),
      });
      assert.equal(retest.status, 409);
    }
    db.close();
  }
});

test("the app reaches B3IQ only through @b3iq/sdk", () => {
  const src = new URL("../src/", import.meta.url);
  for (const file of fs.readdirSync(src)) {
    const code = fs.readFileSync(new URL(file, src), "utf8");
    assert.doesNotMatch(code, /\/v1\/[a-z]/, `${file} names an API path: call it through @b3iq/sdk`);
    assert.doesNotMatch(code, /\bfetch\(/, `${file} calls fetch: call B3IQ through @b3iq/sdk`);
  }
});
