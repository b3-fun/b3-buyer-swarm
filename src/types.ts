export type BuyerVerdict = "buy" | "maybe" | "pass";

export type BuyerScale = 50 | 100 | 200;

export type BuyerSegment =
  | "Enterprise Execs"
  | "Finance & CFOs"
  | "Engineering"
  | "Security & IT"
  | "Startup Founders"
  | "Product & Design"
  | "Agencies"
  | "SMB Owners"
  | "Creators & Solo"
  | "Everyday Consumers";

export type RunStatus = "queued" | "booting" | "forking" | "evaluating" | "synthesizing" | "completed" | "failed";

export type InputKind = "url" | "pitch";

export type ExecutionMode = "live" | "wave" | "demo";

export interface ServerTimingPhase {
  name: string;
  dur_ms: number;
}

export interface ForkBatchTelemetry {
  batch: number;
  count: number;
  duration_ms: number;
  sandbox_ids: string[];
  server_timing: ServerTimingPhase[];
}

export interface SegmentPmfStat {
  segment: BuyerSegment;
  short_label: string;
  total: number;
  buy: number;
  maybe: number;
  pass: number;
  buy_pct: number;
  avg_wtp_usd: number;
  flipped_to_buy: number;
}

export interface BuyerPersona {
  index: number;
  id: string;
  name: string;
  monogram: string;
  role: string;
  short_role: string;
  context: string;
  segment: BuyerSegment;
  avatar_shape: "hex" | "diamond" | "rings" | "grid" | "split" | "orbit";
  avatar_hue: string;
  budget_monthly_usd: number;
  price_sensitivity: number;
  priorities: string[];
  red_flags: string[];
  voice_hint: string;
}

export interface PriceElasticityPoint {
  price_usd: number;
  buy_probability: number;
}

export interface BuyerVmMetrics {
  vm_hostname: string;
  egress_denied: boolean;
  roi_score: number;
  payback_months: number;
  value_index: number;
  elasticity: PriceElasticityPoint[];
}

export interface BuyerResultRecord {
  id: string;
  run_id: string;
  buyer_index: number;
  persona_id: string;
  name: string;
  monogram: string;
  role: string;
  short_role: string;
  context: string;
  segment: BuyerSegment;
  avatar_shape: BuyerPersona["avatar_shape"];
  avatar_hue: string;
  sandbox_id: string | null;
  status: "pending" | "evaluating" | "done" | "error";
  verdict: BuyerVerdict | null;
  prev_verdict: BuyerVerdict | null;
  flipped_direction: "upgraded_to_buy" | "upgraded_to_maybe" | "regressed" | "unchanged" | null;
  wtp_usd: number | null;
  prev_wtp_usd: number | null;
  reaction: string | null;
  bullets: string[];
  dealbreaker: string | null;
  suggested_fix: string | null;
  vm_metrics: BuyerVmMetrics | null;
  exec_ms: number | null;
  infer_ms: number | null;
  total_ms: number | null;
  prompt_tokens: number;
  completion_tokens: number;
  error_message: string | null;
  finished_at: string | null;
}

export interface AbLiftSummary {
  baseline_run_id: string;
  pitch_fix: string;
  baseline_would_buy_pct: number;
  new_would_buy_pct: number;
  delta_pts: number;
  baseline_buy_count: number;
  new_buy_count: number;
  baseline_avg_wtp_usd: number;
  new_avg_wtp_usd: number;
  wtp_delta_usd: number;
  flipped_to_buy_ids: string[];
  upgraded_to_maybe_ids: string[];
  regressed_ids: string[];
  unchanged_count: number;
}

export interface ScrapedSiteContext {
  url: string;
  domain: string;
  title: string;
  headline: string;
  summary: string;
  detected_price: string | null;
  detected_price_usd: number | null;
  char_count: number;
  duration_ms: number;
}

export interface RunRecord {
  id: string;
  preset_id: string | null;
  parent_run_id: string | null;
  pitch_fix: string | null;
  buyer_count: BuyerScale;
  input_kind: InputKind;
  raw_input: string;
  target_label: string;
  target_url: string | null;
  price_label: string;
  reference_price_usd: number;
  scraped_context: ScrapedSiteContext | null;
  model: string;
  inference?: {
    verified: boolean;
    models: string[];
    alias_fallbacks: number;
    verdicts: number;
    missing: number;
    summary: "model" | "local" | "demo" | "none";
    brief: "model" | "raw" | "unused" | "unavailable";
  } | null;
  status: RunStatus;
  execution_mode: ExecutionMode;
  parent_sandbox_id: string | null;
  scrape_ms: number | null;
  boot_ms: number | null;
  seed_ms: number | null;
  fork_ms: number | null;
  fork_batches: ForkBatchTelemetry[];
  eval_ms: number | null;
  synth_ms: number | null;
  cleanup_ms: number | null;
  total_ms: number | null;
  sandboxes_total: number;
  sandboxes_cleaned: number;
  peak_concurrent_vms: number;
  would_buy_count: number;
  maybe_count: number;
  pass_count: number;
  would_buy_pct: number;
  avg_wtp_usd: number;
  min_wtp_usd: number;
  max_wtp_usd: number;
  segment_stats: SegmentPmfStat[];
  top_hook: string | null;
  top_dealbreaker: string | null;
  recommended_fix: string | null;
  ab_lift: AbLiftSummary | null;
  cost_usd: number;
  prompt_tokens: number;
  completion_tokens: number;
  legacy_est_s: number;
  legacy_est_cost_usd: number;
  error_message: string | null;
  demo_mode: boolean;
  created_at: string;
  finished_at: string | null;
  buyers: BuyerResultRecord[];
}

export interface RunSummary {
  id: string;
  preset_id: string | null;
  parent_run_id: string | null;
  pitch_fix: string | null;
  buyer_count: BuyerScale;
  input_kind: InputKind;
  target_label: string;
  price_label: string;
  status: RunStatus;
  execution_mode: ExecutionMode;
  would_buy_count: number;
  maybe_count: number;
  pass_count: number;
  would_buy_pct: number;
  avg_wtp_usd: number;
  ab_delta_pts: number | null;
  fork_ms: number | null;
  total_ms: number | null;
  cost_usd: number;
  sandboxes_total: number;
  sandboxes_cleaned: number;
  peak_concurrent_vms: number;
  created_at: string;
  finished_at: string | null;
}

export interface CreateRunInput {
  input: string;
  buyer_count?: BuyerScale | null;
  price_usd?: number | null;
  price_label?: string | null;
  preset_id?: string | null;
  parent_run_id?: string | null;
  pitch_fix?: string | null;
}

export interface PresetTarget {
  id: string;
  label: string;
  kind: InputKind;
  input: string;
  price_label: string;
  reference_price_usd: number;
  tagline: string;
}

export type RunEventType =
  | "snapshot"
  | "scrape_done"
  | "parent_booted"
  | "wave_forked"
  | "fork_complete"
  | "buyer_done"
  | "synthesis_done"
  | "cleanup_done"
  | "run_complete"
  | "run_error";

export interface RunEvent {
  type: RunEventType;
  run_id: string;
  ts: string;
  payload: Record<string, unknown>;
}
