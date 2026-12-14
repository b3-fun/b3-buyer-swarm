import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  AbLiftSummary,
  BuyerResultRecord,
  BuyerScale,
  BuyerSegment,
  BuyerVerdict,
  BuyerVmMetrics,
  ExecutionMode,
  ForkBatchTelemetry,
  InputKind,
  RunRecord,
  RunStatus,
  RunSummary,
  ScrapedSiteContext,
  SegmentPmfStat,
} from "./types.ts";

export class BuyerSwarmDB {
  readonly dbPath: string;
  readonly #db: DatabaseSync;
  #closed = false;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
    if (dbPath !== ":memory:") {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.#db = new DatabaseSync(dbPath);
    this.#db.exec("PRAGMA journal_mode = WAL;");
    this.#db.exec("PRAGMA synchronous = NORMAL;");
    this.#db.exec("PRAGMA foreign_keys = ON;");
    this.#db.exec("PRAGMA busy_timeout = 5000;");
    this.#migrate();
  }

  #migrate(): void {
    this.#db.exec(`
      CREATE TABLE IF NOT EXISTS runs (
        id TEXT PRIMARY KEY,
        preset_id TEXT,
        parent_run_id TEXT,
        pitch_fix TEXT,
        buyer_count INTEGER NOT NULL DEFAULT 100,
        input_kind TEXT NOT NULL,
        raw_input TEXT NOT NULL,
        target_label TEXT NOT NULL,
        target_url TEXT,
        price_label TEXT NOT NULL,
        reference_price_usd REAL NOT NULL,
        scraped_context_json TEXT,
        model TEXT NOT NULL,
        status TEXT NOT NULL,
        execution_mode TEXT NOT NULL DEFAULT 'live',
        parent_sandbox_id TEXT,
        scrape_ms REAL,
        boot_ms REAL,
        seed_ms REAL,
        fork_ms REAL,
        fork_batches_json TEXT NOT NULL DEFAULT '[]',
        eval_ms REAL,
        synth_ms REAL,
        cleanup_ms REAL,
        total_ms REAL,
        sandboxes_total INTEGER NOT NULL DEFAULT 0,
        sandboxes_cleaned INTEGER NOT NULL DEFAULT 0,
        peak_concurrent_vms INTEGER NOT NULL DEFAULT 0,
        would_buy_count INTEGER NOT NULL DEFAULT 0,
        maybe_count INTEGER NOT NULL DEFAULT 0,
        pass_count INTEGER NOT NULL DEFAULT 0,
        would_buy_pct INTEGER NOT NULL DEFAULT 0,
        avg_wtp_usd REAL NOT NULL DEFAULT 0,
        min_wtp_usd REAL NOT NULL DEFAULT 0,
        max_wtp_usd REAL NOT NULL DEFAULT 0,
        segment_stats_json TEXT NOT NULL DEFAULT '[]',
        top_hook TEXT,
        top_dealbreaker TEXT,
        recommended_fix TEXT,
        ab_lift_json TEXT,
        cost_usd REAL NOT NULL DEFAULT 0,
        prompt_tokens INTEGER NOT NULL DEFAULT 0,
        completion_tokens INTEGER NOT NULL DEFAULT 0,
        legacy_est_s REAL NOT NULL DEFAULT 390,
        legacy_est_cost_usd REAL NOT NULL DEFAULT 1.8,
        error_message TEXT,
        demo_mode INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        finished_at TEXT
      );

      CREATE TABLE IF NOT EXISTS buyer_results (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
        buyer_index INTEGER NOT NULL,
        persona_id TEXT NOT NULL,
        name TEXT NOT NULL,
        monogram TEXT NOT NULL,
        role TEXT NOT NULL,
        short_role TEXT NOT NULL DEFAULT '',
        context TEXT NOT NULL,
        segment TEXT NOT NULL,
        avatar_shape TEXT NOT NULL,
        avatar_hue TEXT NOT NULL,
        sandbox_id TEXT,
        status TEXT NOT NULL,
        verdict TEXT,
        prev_verdict TEXT,
        flipped_direction TEXT,
        wtp_usd REAL,
        prev_wtp_usd REAL,
        reaction TEXT,
        bullets_json TEXT NOT NULL DEFAULT '[]',
        dealbreaker TEXT,
        suggested_fix TEXT,
        vm_metrics_json TEXT,
        exec_ms REAL,
        infer_ms REAL,
        total_ms REAL,
        prompt_tokens INTEGER NOT NULL DEFAULT 0,
        completion_tokens INTEGER NOT NULL DEFAULT 0,
        error_message TEXT,
        finished_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_runs_created_at ON runs(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_buyer_results_run ON buyer_results(run_id, buyer_index);
    `);

    // Forward-compatible column additions for existing local SQLite files
    this.#ensureColumn("runs", "inference_json", "TEXT");
    this.#ensureColumn("runs", "buyer_count", "INTEGER NOT NULL DEFAULT 100");
    this.#ensureColumn("runs", "peak_concurrent_vms", "INTEGER NOT NULL DEFAULT 0");
    this.#ensureColumn("runs", "segment_stats_json", "TEXT NOT NULL DEFAULT '[]'");
    this.#ensureColumn("buyer_results", "short_role", "TEXT NOT NULL DEFAULT ''");
  }

  #ensureColumn(table: string, col: string, ddl: string): void {
    const cols = this.#db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === col)) {
      this.#db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl}`);
    }
  }

  ping(): boolean {
    if (this.#closed) return false;
    try {
      const row = this.#db.prepare("SELECT 1 AS ok").get() as { ok?: number } | undefined;
      return row?.ok === 1;
    } catch {
      return false;
    }
  }

  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    this.#db.close();
  }

  countRuns(): number {
    const row = this.#db.prepare("SELECT COUNT(*) AS cnt FROM runs").get() as { cnt: number };
    return Number(row?.cnt ?? 0);
  }

  markInterruptedRuns(): number {
    const now = new Date().toISOString();
    const res = this.#db
      .prepare(
        `UPDATE runs
         SET status = 'failed',
             error_message = COALESCE(error_message, 'Run interrupted by service restart'),
             finished_at = COALESCE(finished_at, ?)
         WHERE status IN ('queued', 'booting', 'forking', 'evaluating', 'synthesizing')`,
      )
      .run(now);
    return Number(res.changes ?? 0);
  }

  createRun(run: RunRecord): void {
    this.#db.exec("BEGIN");
    try {
      this.#db
        .prepare(
          `INSERT INTO runs (
            id, preset_id, parent_run_id, pitch_fix, buyer_count, input_kind, raw_input, target_label, target_url,
            price_label, reference_price_usd, scraped_context_json, model, status, execution_mode,
            parent_sandbox_id, scrape_ms, boot_ms, seed_ms, fork_ms, fork_batches_json,
            eval_ms, synth_ms, cleanup_ms, total_ms, sandboxes_total, sandboxes_cleaned, peak_concurrent_vms,
            would_buy_count, maybe_count, pass_count, would_buy_pct, avg_wtp_usd, min_wtp_usd, max_wtp_usd,
            segment_stats_json, top_hook, top_dealbreaker, recommended_fix, ab_lift_json, cost_usd,
            prompt_tokens, completion_tokens, legacy_est_s, legacy_est_cost_usd, error_message, demo_mode,
            created_at, finished_at
          ) VALUES (
            ?, ?, ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?,
            ?, ?
          )`,
        )
        .run(
          run.id,
          run.preset_id,
          run.parent_run_id,
          run.pitch_fix,
          run.buyer_count,
          run.input_kind,
          run.raw_input,
          run.target_label,
          run.target_url,
          run.price_label,
          run.reference_price_usd,
          run.scraped_context ? JSON.stringify(run.scraped_context) : null,
          run.model,
          run.status,
          run.execution_mode,
          run.parent_sandbox_id,
          run.scrape_ms,
          run.boot_ms,
          run.seed_ms,
          run.fork_ms,
          JSON.stringify(run.fork_batches),
          run.eval_ms,
          run.synth_ms,
          run.cleanup_ms,
          run.total_ms,
          run.sandboxes_total,
          run.sandboxes_cleaned,
          run.peak_concurrent_vms,
          run.would_buy_count,
          run.maybe_count,
          run.pass_count,
          run.would_buy_pct,
          run.avg_wtp_usd,
          run.min_wtp_usd,
          run.max_wtp_usd,
          JSON.stringify(run.segment_stats),
          run.top_hook,
          run.top_dealbreaker,
          run.recommended_fix,
          run.ab_lift ? JSON.stringify(run.ab_lift) : null,
          run.cost_usd,
          run.prompt_tokens,
          run.completion_tokens,
          run.legacy_est_s,
          run.legacy_est_cost_usd,
          run.error_message,
          run.demo_mode ? 1 : 0,
          run.created_at,
          run.finished_at,
        );

      const insertBuyer = this.#db.prepare(
        `INSERT INTO buyer_results (
          id, run_id, buyer_index, persona_id, name, monogram, role, short_role, context, segment,
          avatar_shape, avatar_hue, sandbox_id, status, verdict, prev_verdict, flipped_direction,
          wtp_usd, prev_wtp_usd, reaction, bullets_json, dealbreaker, suggested_fix, vm_metrics_json,
          exec_ms, infer_ms, total_ms, prompt_tokens, completion_tokens, error_message, finished_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?
        )`,
      );

      for (const b of run.buyers) {
        insertBuyer.run(
          b.id,
          b.run_id,
          b.buyer_index,
          b.persona_id,
          b.name,
          b.monogram,
          b.role,
          b.short_role,
          b.context,
          b.segment,
          b.avatar_shape,
          b.avatar_hue,
          b.sandbox_id,
          b.status,
          b.verdict,
          b.prev_verdict,
          b.flipped_direction,
          b.wtp_usd,
          b.prev_wtp_usd,
          b.reaction,
          JSON.stringify(b.bullets),
          b.dealbreaker,
          b.suggested_fix,
          b.vm_metrics ? JSON.stringify(b.vm_metrics) : null,
          b.exec_ms,
          b.infer_ms,
          b.total_ms,
          b.prompt_tokens,
          b.completion_tokens,
          b.error_message,
          b.finished_at,
        );
      }

      this.#db.exec("COMMIT");
    } catch (err) {
      this.#db.exec("ROLLBACK");
      throw err;
    }
  }

  updateRun(runId: string, patch: Partial<Omit<RunRecord, "id" | "buyers" | "created_at">>): void {
    const sets: string[] = [];
    const values: Array<string | number | null> = [];
    const setCol = (col: string, val: string | number | null) => {
      sets.push(`${col} = ?`);
      values.push(val);
    };

    if (patch.target_label !== undefined) setCol("target_label", patch.target_label);
    if (patch.price_label !== undefined) setCol("price_label", patch.price_label);
    if (patch.reference_price_usd !== undefined) setCol("reference_price_usd", patch.reference_price_usd);
    if (patch.scraped_context !== undefined)
      setCol("scraped_context_json", patch.scraped_context ? JSON.stringify(patch.scraped_context) : null);
    if (patch.status !== undefined) setCol("status", patch.status);
    if (patch.execution_mode !== undefined) setCol("execution_mode", patch.execution_mode);
    if (patch.parent_sandbox_id !== undefined) setCol("parent_sandbox_id", patch.parent_sandbox_id);
    if (patch.scrape_ms !== undefined) setCol("scrape_ms", patch.scrape_ms);
    if (patch.boot_ms !== undefined) setCol("boot_ms", patch.boot_ms);
    if (patch.seed_ms !== undefined) setCol("seed_ms", patch.seed_ms);
    if (patch.fork_ms !== undefined) setCol("fork_ms", patch.fork_ms);
    if (patch.fork_batches !== undefined) setCol("fork_batches_json", JSON.stringify(patch.fork_batches));
    if (patch.eval_ms !== undefined) setCol("eval_ms", patch.eval_ms);
    if (patch.synth_ms !== undefined) setCol("synth_ms", patch.synth_ms);
    if (patch.cleanup_ms !== undefined) setCol("cleanup_ms", patch.cleanup_ms);
    if (patch.total_ms !== undefined) setCol("total_ms", patch.total_ms);
    if (patch.sandboxes_total !== undefined) setCol("sandboxes_total", patch.sandboxes_total);
    if (patch.sandboxes_cleaned !== undefined) setCol("sandboxes_cleaned", patch.sandboxes_cleaned);
    if (patch.peak_concurrent_vms !== undefined) setCol("peak_concurrent_vms", patch.peak_concurrent_vms);
    if (patch.would_buy_count !== undefined) setCol("would_buy_count", patch.would_buy_count);
    if (patch.maybe_count !== undefined) setCol("maybe_count", patch.maybe_count);
    if (patch.pass_count !== undefined) setCol("pass_count", patch.pass_count);
    if (patch.would_buy_pct !== undefined) setCol("would_buy_pct", patch.would_buy_pct);
    if (patch.avg_wtp_usd !== undefined) setCol("avg_wtp_usd", patch.avg_wtp_usd);
    if (patch.min_wtp_usd !== undefined) setCol("min_wtp_usd", patch.min_wtp_usd);
    if (patch.max_wtp_usd !== undefined) setCol("max_wtp_usd", patch.max_wtp_usd);
    if (patch.segment_stats !== undefined) setCol("segment_stats_json", JSON.stringify(patch.segment_stats));
    if (patch.top_hook !== undefined) setCol("top_hook", patch.top_hook);
    if (patch.top_dealbreaker !== undefined) setCol("top_dealbreaker", patch.top_dealbreaker);
    if (patch.recommended_fix !== undefined) setCol("recommended_fix", patch.recommended_fix);
    if (patch.ab_lift !== undefined) setCol("ab_lift_json", patch.ab_lift ? JSON.stringify(patch.ab_lift) : null);
    if (patch.inference !== undefined) setCol("inference_json", JSON.stringify(patch.inference));
    if (patch.cost_usd !== undefined) setCol("cost_usd", patch.cost_usd);
    if (patch.prompt_tokens !== undefined) setCol("prompt_tokens", patch.prompt_tokens);
    if (patch.completion_tokens !== undefined) setCol("completion_tokens", patch.completion_tokens);
    if (patch.error_message !== undefined) setCol("error_message", patch.error_message);
    if (patch.finished_at !== undefined) setCol("finished_at", patch.finished_at);

    if (sets.length === 0) return;
    values.push(runId);
    this.#db.prepare(`UPDATE runs SET ${sets.join(", ")} WHERE id = ?`).run(...values);
  }

  updateBuyer(buyerId: string, patch: Partial<Omit<BuyerResultRecord, "id" | "run_id" | "buyer_index">>): void {
    const sets: string[] = [];
    const values: Array<string | number | null> = [];
    const setCol = (col: string, val: string | number | null) => {
      sets.push(`${col} = ?`);
      values.push(val);
    };

    if (patch.sandbox_id !== undefined) setCol("sandbox_id", patch.sandbox_id);
    if (patch.status !== undefined) setCol("status", patch.status);
    if (patch.verdict !== undefined) setCol("verdict", patch.verdict);
    if (patch.flipped_direction !== undefined) setCol("flipped_direction", patch.flipped_direction);
    if (patch.wtp_usd !== undefined) setCol("wtp_usd", patch.wtp_usd);
    if (patch.reaction !== undefined) setCol("reaction", patch.reaction);
    if (patch.bullets !== undefined) setCol("bullets_json", JSON.stringify(patch.bullets));
    if (patch.dealbreaker !== undefined) setCol("dealbreaker", patch.dealbreaker);
    if (patch.suggested_fix !== undefined) setCol("suggested_fix", patch.suggested_fix);
    if (patch.vm_metrics !== undefined)
      setCol("vm_metrics_json", patch.vm_metrics ? JSON.stringify(patch.vm_metrics) : null);
    if (patch.exec_ms !== undefined) setCol("exec_ms", patch.exec_ms);
    if (patch.infer_ms !== undefined) setCol("infer_ms", patch.infer_ms);
    if (patch.total_ms !== undefined) setCol("total_ms", patch.total_ms);
    if (patch.prompt_tokens !== undefined) setCol("prompt_tokens", patch.prompt_tokens);
    if (patch.completion_tokens !== undefined) setCol("completion_tokens", patch.completion_tokens);
    if (patch.error_message !== undefined) setCol("error_message", patch.error_message);
    if (patch.finished_at !== undefined) setCol("finished_at", patch.finished_at);

    if (sets.length === 0) return;
    values.push(buyerId);
    this.#db.prepare(`UPDATE buyer_results SET ${sets.join(", ")} WHERE id = ?`).run(...values);
  }

  getRun(runId: string): RunRecord | null {
    const row = this.#db.prepare("SELECT * FROM runs WHERE id = ?").get(runId) as Record<string, unknown> | undefined;
    if (!row) return null;
    const buyerRows = this.#db
      .prepare("SELECT * FROM buyer_results WHERE run_id = ? ORDER BY buyer_index ASC")
      .all(runId) as Array<Record<string, unknown>>;
    return this.#rowToRun(row, buyerRows);
  }

  listRuns(limit = 30): RunSummary[] {
    const clamped = Math.min(100, Math.max(1, limit));
    const rows = this.#db
      .prepare(
        `SELECT id, preset_id, parent_run_id, pitch_fix, buyer_count, input_kind, target_label, price_label,
                status, execution_mode, would_buy_count, maybe_count, pass_count, would_buy_pct,
                avg_wtp_usd, ab_lift_json, fork_ms, total_ms, cost_usd, sandboxes_total, sandboxes_cleaned,
                peak_concurrent_vms, created_at, finished_at
         FROM runs
         ORDER BY created_at DESC
         LIMIT ?`,
      )
      .all(clamped) as Array<Record<string, unknown>>;

    return rows.map((row) => {
      const abLift = safeJsonParse<AbLiftSummary | null>(row.ab_lift_json, null);
      return {
        id: String(row.id),
        preset_id: nullableStr(row.preset_id),
        parent_run_id: nullableStr(row.parent_run_id),
        pitch_fix: nullableStr(row.pitch_fix),
        buyer_count: normalizeScale(Number(row.buyer_count ?? 100)),
        input_kind: String(row.input_kind) as InputKind,
        target_label: String(row.target_label),
        price_label: String(row.price_label),
        status: String(row.status) as RunStatus,
        execution_mode: String(row.execution_mode) as ExecutionMode,
        would_buy_count: Number(row.would_buy_count ?? 0),
        maybe_count: Number(row.maybe_count ?? 0),
        pass_count: Number(row.pass_count ?? 0),
        would_buy_pct: Number(row.would_buy_pct ?? 0),
        avg_wtp_usd: Number(row.avg_wtp_usd ?? 0),
        ab_delta_pts: abLift ? abLift.delta_pts : null,
        fork_ms: nullableNum(row.fork_ms),
        total_ms: nullableNum(row.total_ms),
        cost_usd: Number(row.cost_usd ?? 0),
        sandboxes_total: Number(row.sandboxes_total ?? 0),
        sandboxes_cleaned: Number(row.sandboxes_cleaned ?? 0),
        peak_concurrent_vms: Number(row.peak_concurrent_vms ?? 0),
        created_at: String(row.created_at),
        finished_at: nullableStr(row.finished_at),
      };
    });
  }

  deleteRun(runId: string): boolean {
    const res = this.#db.prepare("DELETE FROM runs WHERE id = ?").run(runId);
    return Number(res.changes ?? 0) > 0;
  }

  #rowToRun(row: Record<string, unknown>, buyerRows: Array<Record<string, unknown>>): RunRecord {
    return {
      id: String(row.id),
      preset_id: nullableStr(row.preset_id),
      parent_run_id: nullableStr(row.parent_run_id),
      pitch_fix: nullableStr(row.pitch_fix),
      buyer_count: normalizeScale(Number(row.buyer_count ?? buyerRows.length ?? 100)),
      input_kind: String(row.input_kind) as InputKind,
      raw_input: String(row.raw_input),
      target_label: String(row.target_label),
      target_url: nullableStr(row.target_url),
      price_label: String(row.price_label),
      reference_price_usd: Number(row.reference_price_usd ?? 29),
      scraped_context: safeJsonParse<ScrapedSiteContext | null>(row.scraped_context_json, null),
      model: String(row.model),
      inference: safeJsonParse<RunRecord["inference"]>(row.inference_json, null),
      status: String(row.status) as RunStatus,
      execution_mode: String(row.execution_mode) as ExecutionMode,
      parent_sandbox_id: nullableStr(row.parent_sandbox_id),
      scrape_ms: nullableNum(row.scrape_ms),
      boot_ms: nullableNum(row.boot_ms),
      seed_ms: nullableNum(row.seed_ms),
      fork_ms: nullableNum(row.fork_ms),
      fork_batches: safeJsonParse<ForkBatchTelemetry[]>(row.fork_batches_json, []),
      eval_ms: nullableNum(row.eval_ms),
      synth_ms: nullableNum(row.synth_ms),
      cleanup_ms: nullableNum(row.cleanup_ms),
      total_ms: nullableNum(row.total_ms),
      sandboxes_total: Number(row.sandboxes_total ?? 0),
      sandboxes_cleaned: Number(row.sandboxes_cleaned ?? 0),
      peak_concurrent_vms: Number(row.peak_concurrent_vms ?? 0),
      would_buy_count: Number(row.would_buy_count ?? 0),
      maybe_count: Number(row.maybe_count ?? 0),
      pass_count: Number(row.pass_count ?? 0),
      would_buy_pct: Number(row.would_buy_pct ?? 0),
      avg_wtp_usd: Number(row.avg_wtp_usd ?? 0),
      min_wtp_usd: Number(row.min_wtp_usd ?? 0),
      max_wtp_usd: Number(row.max_wtp_usd ?? 0),
      segment_stats: safeJsonParse<SegmentPmfStat[]>(row.segment_stats_json, []),
      top_hook: nullableStr(row.top_hook),
      top_dealbreaker: nullableStr(row.top_dealbreaker),
      recommended_fix: nullableStr(row.recommended_fix),
      ab_lift: safeJsonParse<AbLiftSummary | null>(row.ab_lift_json, null),
      cost_usd: Number(row.cost_usd ?? 0),
      prompt_tokens: Number(row.prompt_tokens ?? 0),
      completion_tokens: Number(row.completion_tokens ?? 0),
      legacy_est_s: Number(row.legacy_est_s ?? 390),
      legacy_est_cost_usd: Number(row.legacy_est_cost_usd ?? 1.8),
      error_message: nullableStr(row.error_message),
      demo_mode: Number(row.demo_mode ?? 0) === 1,
      created_at: String(row.created_at),
      finished_at: nullableStr(row.finished_at),
      buyers: buyerRows.map((b) => this.#rowToBuyer(b)),
    };
  }

  #rowToBuyer(row: Record<string, unknown>): BuyerResultRecord {
    const role = String(row.role);
    const shortRole = String(row.short_role || "").trim() || role.split(/\s+/)[0];
    return {
      id: String(row.id),
      run_id: String(row.run_id),
      buyer_index: Number(row.buyer_index ?? 0),
      persona_id: String(row.persona_id),
      name: String(row.name),
      monogram: String(row.monogram),
      role,
      short_role: shortRole,
      context: String(row.context),
      segment: String(row.segment) as BuyerSegment,
      avatar_shape: String(row.avatar_shape) as BuyerResultRecord["avatar_shape"],
      avatar_hue: String(row.avatar_hue),
      sandbox_id: nullableStr(row.sandbox_id),
      status: String(row.status) as BuyerResultRecord["status"],
      verdict: nullableStr(row.verdict) as BuyerVerdict | null,
      prev_verdict: nullableStr(row.prev_verdict) as BuyerVerdict | null,
      flipped_direction: nullableStr(row.flipped_direction) as BuyerResultRecord["flipped_direction"],
      wtp_usd: nullableNum(row.wtp_usd),
      prev_wtp_usd: nullableNum(row.prev_wtp_usd),
      reaction: nullableStr(row.reaction),
      bullets: safeJsonParse<string[]>(row.bullets_json, []),
      dealbreaker: nullableStr(row.dealbreaker),
      suggested_fix: nullableStr(row.suggested_fix),
      vm_metrics: safeJsonParse<BuyerVmMetrics | null>(row.vm_metrics_json, null),
      exec_ms: nullableNum(row.exec_ms),
      infer_ms: nullableNum(row.infer_ms),
      total_ms: nullableNum(row.total_ms),
      prompt_tokens: Number(row.prompt_tokens ?? 0),
      completion_tokens: Number(row.completion_tokens ?? 0),
      error_message: nullableStr(row.error_message),
      finished_at: nullableStr(row.finished_at),
    };
  }
}

function normalizeScale(raw: number): BuyerScale {
  if (raw === 50 || raw === 200) return raw;
  return 100;
}

function nullableStr(val: unknown): string | null {
  return typeof val === "string" && val.length > 0 ? val : null;
}

function nullableNum(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  return null;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
