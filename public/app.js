/* ============================================================================
   Buyer Swarm v2 Client — 100/200-Buyer 10x10 Stadium Matrix, 10-Segment PMF,
   Live Streaming Quote Rail, Dynamic Speed Race & A/B Conversion Lift
   ============================================================================ */

const GAUGE_CIRCUMFERENCE = 2 * Math.PI * 19; // 119.38

const SEGMENT_ORDER = [
  "Enterprise Execs",
  "Finance & CFOs",
  "Engineering",
  "Security & IT",
  "Startup Founders",
  "Product & Design",
  "Agencies",
  "SMB Owners",
  "Creators & Solo",
  "Everyday Consumers",
];

const SEGMENT_SHORT = {
  "Enterprise Execs": "Enterprise",
  "Finance & CFOs": "Finance",
  Engineering: "Engineering",
  "Security & IT": "Security",
  "Startup Founders": "Founders",
  "Product & Design": "Product",
  Agencies: "Agencies",
  "SMB Owners": "SMB",
  "Creators & Solo": "Creators",
  "Everyday Consumers": "Consumers",
};

const state = {
  presets: [],
  personas100: [],
  legacyBaselines: {},
  runs: [],
  activeRun: null,
  selectedScale: 100,
  activeFilter: "all",
  activeSegment: null,
  activeFeedMode: "mix",
  eventSource: null,
  raceRaf: null,
  raceStartedAt: 0,
  liveSpawned: 0,
  livePeakVms: 0,
  renderQueued: false,
  poppedIndices: new Set(),
};

const els = {
  brandSubtitle: document.getElementById("brand-subtitle"),
  runtimeStatus: document.getElementById("runtime-status"),
  runtimeLabel: document.getElementById("runtime-label"),
  btnHistory: document.getElementById("btn-history"),
  historyCount: document.getElementById("history-count"),
  btnThemeToggle: document.getElementById("btn-theme-toggle"),

  pitchForm: document.getElementById("pitch-form"),
  inputTarget: document.getElementById("input-target"),
  inputPrice: document.getElementById("input-price"),
  scalePicker: document.getElementById("scale-picker"),
  btnLaunch: document.getElementById("btn-launch"),
  btnLaunchLabel: document.getElementById("btn-launch-label"),
  presetChips: document.getElementById("preset-chips"),
  presetMeta: document.getElementById("preset-meta"),

  abBanner: document.getElementById("ab-lift-banner"),
  abLiftHeadline: document.getElementById("ab-lift-headline"),
  abLiftSub: document.getElementById("ab-lift-sub"),
  abFixChip: document.getElementById("ab-fix-chip"),
  btnViewBaseline: document.getElementById("btn-view-baseline"),

  gaugeArc: document.getElementById("gauge-arc"),
  kpiWouldBuy: document.getElementById("kpi-would-buy"),
  kpiAbDelta: document.getElementById("kpi-ab-delta"),
  kpiSplit: document.getElementById("kpi-split"),
  kpiWtp: document.getElementById("kpi-wtp"),
  kpiWtpDelta: document.getElementById("kpi-wtp-delta"),
  kpiWtpRange: document.getElementById("kpi-wtp-range"),
  pmfBars: document.getElementById("pmf-bars"),
  kpiTopHook: document.getElementById("kpi-top-hook"),
  kpiDealbreaker: document.getElementById("kpi-dealbreaker"),

  raceMultiplier: document.getElementById("race-multiplier"),
  raceB3Meta: document.getElementById("race-b3-meta"),
  raceB3Bar: document.getElementById("race-b3-bar"),
  raceLegacyMeta: document.getElementById("race-legacy-meta"),
  raceLegacyBar: document.getElementById("race-legacy-bar"),

  retestForm: document.getElementById("retest-form"),
  inputFix: document.getElementById("input-fix"),
  btnRetest: document.getElementById("btn-retest"),
  btnRetestLabel: document.getElementById("btn-retest-label"),

  stadiumTitle: document.getElementById("stadium-title"),
  targetBadge: document.getElementById("target-badge"),
  waveTelemetry: document.getElementById("wave-telemetry"),
  btnClearSegment: document.getElementById("btn-clear-segment"),
  filterTabs: document.getElementById("filter-tabs"),
  tabFlipped: document.getElementById("tab-flipped"),
  cntAll: document.getElementById("cnt-all"),
  cntBuy: document.getElementById("cnt-buy"),
  cntMaybe: document.getElementById("cnt-maybe"),
  cntPass: document.getElementById("cnt-pass"),
  cntFlipped: document.getElementById("cnt-flipped"),
  stadiumMatrix: document.getElementById("stadium-matrix"),

  feedTabs: document.getElementById("feed-tabs"),
  feedTabFlipped: document.getElementById("feed-tab-flipped"),
  quoteFeed: document.getElementById("quote-feed"),
  tileTooltip: document.getElementById("tile-tooltip"),

  infraPill: document.getElementById("infra-pill"),
  infraMetricsInline: document.getElementById("infra-metrics-inline"),
  proofMode: document.getElementById("proof-mode"),
  proofBoot: document.getElementById("proof-boot"),
  proofFork: document.getElementById("proof-fork"),
  proofCleanup: document.getElementById("proof-cleanup"),
  proofCost: document.getElementById("proof-cost"),
  proofScrapeBox: document.getElementById("proof-scrape-box"),
  proofScrapeMs: document.getElementById("proof-scrape-ms"),
  proofScrapeText: document.getElementById("proof-scrape-text"),
  proofBatches: document.getElementById("proof-batches"),
  proofVmTbody: document.getElementById("proof-vm-tbody"),

  buyerDialog: document.getElementById("buyer-dialog"),
  dlgAvatar: document.getElementById("dlg-avatar"),
  dlgBuyerName: document.getElementById("dlg-buyer-name"),
  dlgBuyerRole: document.getElementById("dlg-buyer-role"),
  dlgVerdictPill: document.getElementById("dlg-verdict-pill"),
  dlgWtp: document.getElementById("dlg-wtp"),
  dlgFlipPill: document.getElementById("dlg-flip-pill"),
  dlgReaction: document.getElementById("dlg-reaction"),
  dlgBullets: document.getElementById("dlg-bullets"),
  dlgDealbreaker: document.getElementById("dlg-dealbreaker"),
  dlgFix: document.getElementById("dlg-fix"),
  dlgRoi: document.getElementById("dlg-roi"),
  dlgElasticity: document.getElementById("dlg-elasticity"),
  dlgVmId: document.getElementById("dlg-vm-id"),
  dlgVmTiming: document.getElementById("dlg-vm-timing"),

  historyDialog: document.getElementById("history-dialog"),
  historyList: document.getElementById("history-list"),
};

/* ── Helpers ──────────────────────────────────────────────────────────────── */
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtSec(ms) {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return "—";
  return `${(ms / 1000).toFixed(1)}s`;
}

function fmtMs(ms) {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return "—";
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${Math.round(ms)} ms`;
}

function fmtCost(usd) {
  if (typeof usd !== "number" || !Number.isFinite(usd)) return "$0.000";
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(3)}`;
}

function fmtLegacyTime(sec) {
  if (sec >= 120) return `~${(sec / 60).toFixed(1)} min est`;
  return `~${Math.round(sec)}s est`;
}

function getLegacyForScale(scale) {
  const cached = state.legacyBaselines[scale];
  if (cached) return cached;
  const est_duration_s = Math.round(scale * 3.9);
  const est_cost_usd = Math.round(scale * 0.018 * 100) / 100;
  return { est_duration_s, est_cost_usd, est_duration_label: fmtLegacyTime(est_duration_s) };
}

function buildGeometricAvatarSvg(buyer) {
  const hue = buyer.avatar_hue || "#2563eb";
  const mono = escapeHtml(buyer.monogram || "AI");
  let pattern = "";
  switch (buyer.avatar_shape) {
    case "hex":
      pattern = `<polygon points="14,2 25,8 25,20 14,26 3,20 3,8" fill="white" fill-opacity="0.18"/>`;
      break;
    case "diamond":
      pattern = `<polygon points="14,2 26,14 14,26 2,14" fill="white" fill-opacity="0.18"/>`;
      break;
    case "rings":
      pattern = `<circle cx="22" cy="6" r="10" fill="none" stroke="white" stroke-opacity="0.24" stroke-width="2"/>`;
      break;
    case "grid":
      pattern = `<path d="M9 0v28M19 0v28M0 9h28M0 19h28" stroke="white" stroke-opacity="0.16" stroke-width="1"/>`;
      break;
    case "split":
      pattern = `<path d="M0 0L28 0L0 28Z" fill="white" fill-opacity="0.16"/>`;
      break;
    default:
      pattern = `<circle cx="21" cy="21" r="11" fill="white" fill-opacity="0.16"/>`;
      break;
  }
  return `<svg viewBox="0 0 28 28" width="100%" height="100%" aria-hidden="true">
    <rect width="28" height="28" fill="${escapeHtml(hue)}"/>
    ${pattern}
    <text x="14" y="18.2" text-anchor="middle" fill="#ffffff" font-family="Manrope App, sans-serif" font-size="11" font-weight="800" letter-spacing="-0.03em">${mono}</text>
  </svg>`;
}

function computeLiveSegmentStats(buyers) {
  return SEGMENT_ORDER.map((segment) => {
    const group = buyers.filter((b) => b.segment === segment);
    const done = group.filter((b) => b.status === "done");
    const buy = done.filter((b) => b.verdict === "buy").length;
    const maybe = done.filter((b) => b.verdict === "maybe").length;
    const pass = done.filter((b) => b.verdict === "pass").length;
    return {
      segment,
      short_label: SEGMENT_SHORT[segment] || segment,
      total: group.length,
      buy,
      maybe,
      pass,
      buy_pct: done.length > 0 ? Math.round((buy / done.length) * 100) : 0,
    };
  });
}

/* ── Safari Fallback for <dialog closedby="any"> ──────────────────────────── */
function installDialogLightDismissFallback() {
  if ("closedBy" in HTMLDialogElement.prototype) return;
  const outside = (e, dlg) => {
    const r = dlg.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dlg of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dlg.addEventListener("pointerdown", (e) => { pressedOutside = outside(e, dlg); });
    dlg.addEventListener("pointerup", (e) => { if (pressedOutside && outside(e, dlg)) dlg.close(); });
  }
}

/* ── Theme Toggle ─────────────────────────────────────────────────────────── */
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.content = theme;
}

function initThemeToggle() {
  els.btnThemeToggle.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next);
    try { localStorage.setItem("color-scheme", next); } catch (_) {}
  });
  window.addEventListener("storage", (e) => {
    if (e.key === "color-scheme" && (e.newValue === "dark" || e.newValue === "light")) {
      applyTheme(e.newValue);
    }
  });
}

/* ── Scale Selector ───────────────────────────────────────────────────────── */
function setScale(scale) {
  state.selectedScale = scale;
  for (const btn of els.scalePicker.querySelectorAll("button[data-scale]")) {
    const active = Number(btn.dataset.scale) === scale;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
  const estSec = scale === 50 ? "~4s" : scale === 200 ? "~10s" : "~6s";
  const estCost = scale === 50 ? "~0.5¢" : scale === 200 ? "~1.6¢" : "<1¢";
  els.presetMeta.innerHTML = `
    <span>${scale} AI buyer personas</span>
    <span class="meta-dot" aria-hidden="true">·</span>
    <span>${scale + 1} Firecracker VMs</span>
    <span class="meta-dot" aria-hidden="true">·</span>
    <span>${estSec} · ${estCost} · 0 API keys</span>
  `;
  if (!state.activeRun || state.activeRun.status === "completed" || state.activeRun.status === "failed") {
    els.btnLaunchLabel.textContent = `Unleash ${scale} Buyers`;
    els.brandSubtitle.textContent = `${scale} AI buyer personas`;
  }
}

/* ── Dynamic Speed Race ───────────────────────────────────────────────────── */
function stopRaceLoop() {
  if (state.raceRaf) {
    cancelAnimationFrame(state.raceRaf);
    state.raceRaf = null;
  }
}

function renderSpeedRace(run, liveElapsedMs = null) {
  const scale = run?.buyer_count || state.selectedScale;
  const legacy = getLegacyForScale(scale);
  const legacyS = run?.legacy_est_s || legacy.est_duration_s;
  const legacyCost = run?.legacy_est_cost_usd || legacy.est_cost_usd;

  if (!run) {
    const estS = scale === 50 ? 4 : scale === 200 ? 10 : 6;
    const mult = Math.round(legacyS / estS);
    els.raceMultiplier.textContent = `~${mult}× faster · ~200× cheaper`;
    els.raceMultiplier.dataset.tone = "brand";
    els.raceB3Meta.textContent = `${scale + 1} VMs · ~${estS}s · ~$0.008 · 1 platform`;
    els.raceB3Bar.style.width = "0%";
    els.raceB3Bar.dataset.done = "false";
    els.raceLegacyMeta.textContent = `${fmtLegacyTime(legacyS)} · $${legacyCost.toFixed(2)} · 4 vendors`;
    els.raceLegacyBar.style.width = "0%";
    return;
  }

  const doneCount = run.buyers.filter((b) => b.status === "done").length;

  if (run.status === "failed" || (run.status === "completed" && !run.inference?.verified)) {
    els.raceMultiplier.textContent = run.demo_mode ? "Simulation" : "No comparison";
    els.raceMultiplier.dataset.tone = "quiet";
    els.raceB3Meta.textContent = `${doneCount}/${scale} verdicts`;
    els.raceB3Bar.style.width = `${100 * doneCount / scale}%`;
    els.raceLegacyMeta.textContent = "A verified run is required";
    els.raceLegacyBar.style.width = "0%";
    return;
  }

  if (run.status === "completed") {
    const actualS = Math.max(0.5, (run.total_ms || 5500) / 1000);
    const speedMult = Math.round(legacyS / actualS);
    const costMult = run.cost_usd > 0 ? Math.max(1, Math.round(legacyCost / run.cost_usd)) : 180;
    const legacyPctAtFinish = Math.max(2.2, Math.min(18, (actualS / legacyS) * 100));
    const legacyVmsBooted = Math.max(1, Math.min(scale - 1, Math.round((actualS / legacyS) * scale)));

    els.raceMultiplier.textContent = `${speedMult}× faster · ${costMult}× cheaper`;
    els.raceMultiplier.dataset.tone = "success";
    els.raceB3Meta.textContent = `${actualS.toFixed(1)}s · ${run.sandboxes_total} VMs · ${fmtCost(run.cost_usd)} · 1 platform`;
    els.raceB3Bar.style.width = "100%";
    els.raceB3Bar.dataset.done = "true";

    els.raceLegacyMeta.textContent = `VM ${legacyVmsBooted}/${scale} at ${actualS.toFixed(1)}s · ${fmtLegacyTime(legacyS)} · $${legacyCost.toFixed(2)}`;
    els.raceLegacyBar.style.width = `${legacyPctAtFinish.toFixed(1)}%`;
    return;
  }

  const elapsedS = Math.max(0.1, (liveElapsedMs ?? 100) / 1000);
  const b3Pct = Math.min(97, Math.max(6, (doneCount / scale) * 90 + 6));
  const legacyPct = Math.min(95, Math.max(1.2, (elapsedS / legacyS) * 100));
  const legacyVms = Math.max(1, Math.min(scale - 1, Math.floor((elapsedS / legacyS) * scale) + 1));

  els.raceMultiplier.textContent = `Racing live · ${elapsedS.toFixed(1)}s`;
  els.raceMultiplier.dataset.tone = "brand";
  els.raceB3Meta.textContent =
    doneCount === 0
      ? `Spawning ${scale + 1} microVMs in 10-VM waves…`
      : `Live ${doneCount}/${scale} buyers · ${state.liveSpawned || scale + 1} VMs`;
  els.raceB3Bar.style.width = `${b3Pct.toFixed(1)}%`;
  els.raceB3Bar.dataset.done = "false";

  els.raceLegacyMeta.textContent = `Booting VM ${legacyVms} of ${scale}… ${fmtLegacyTime(legacyS)} · $${legacyCost.toFixed(2)}`;
  els.raceLegacyBar.style.width = `${legacyPct.toFixed(1)}%`;
}

function startRaceLoop(run) {
  stopRaceLoop();
  state.raceStartedAt = performance.now();
  const tick = () => {
    if (!state.activeRun || state.activeRun.id !== run.id) return;
    if (state.activeRun.status === "completed" || state.activeRun.status === "failed") {
      renderSpeedRace(state.activeRun);
      return;
    }
    renderSpeedRace(state.activeRun, performance.now() - state.raceStartedAt);
    state.raceRaf = requestAnimationFrame(tick);
  };
  state.raceRaf = requestAnimationFrame(tick);
}

/* ── Main Renderers ───────────────────────────────────────────────────────── */
function renderPresets() {
  els.presetChips.innerHTML = state.presets
    .map(
      (p) =>
        `<button type="button" class="preset-chip" data-preset-id="${escapeHtml(p.id)}" title="${escapeHtml(p.tagline)}">${escapeHtml(p.label)}</button>`,
    )
    .join("");
}

function updateActivePresetHighlight(presetId) {
  for (const btn of els.presetChips.querySelectorAll(".preset-chip")) {
    btn.classList.toggle("active", btn.dataset.presetId === presetId);
  }
}

function renderPmfBars(segStats) {
  const sorted = [...segStats].sort((a, b) => b.buy_pct - a.buy_pct);
  els.pmfBars.innerHTML = sorted
    .map((s) => {
      const tier = s.buy_pct >= 60 ? "high" : s.buy_pct >= 30 ? "mid" : "low";
      const active = state.activeSegment === s.segment;
      return `
        <button type="button" class="pmf-row${active ? " active" : ""}" data-segment="${escapeHtml(s.segment)}" title="${escapeHtml(s.segment)}: ${s.buy} Buy · ${s.maybe} Maybe · ${s.pass} Pass">
          <span class="pmf-seg-name">${escapeHtml(s.short_label)}</span>
          <span class="pmf-track"><span class="pmf-fill" data-tier="${tier}" style="width: ${Math.max(s.buy_pct > 0 ? 4 : 0, s.buy_pct)}%"></span></span>
          <span class="pmf-pct">${s.buy_pct}%</span>
        </button>
      `;
    })
    .join("");
}

function renderSummary(run) {
  const notice = document.getElementById("inference-notice");
  const info = run?.inference;
  const notes = [];
  if (run?.demo_mode) notes.push("Offline demo · simulated results");
  if (run?.status === "failed") notes.push(run.error_message || "Run failed");
  else if (run?.status === "completed") {
    if (!info) notes.push("This replay predates inference checks.");
    if (info?.missing) notes.push(`Only ${info.verdicts} of ${run.buyer_count} buyers responded. Missing votes are excluded.`);
    if (info?.summary === "local") notes.push("Summary calculated locally.");
    if (info?.brief === "raw") notes.push("Used the original page text.");
    if (info?.brief === "unavailable") notes.push("Page unavailable. Buyers saw only the URL.");
    if (info?.alias_fallbacks) notes.push("Inference used the legacy model name.");
  }
  notice.textContent = notes.join(" ");
  notice.hidden = !notes.length;
  if (!run) {
    els.gaugeArc.style.strokeDashoffset = String(GAUGE_CIRCUMFERENCE);
    els.kpiWouldBuy.textContent = "—";
    els.kpiAbDelta.hidden = true;
    els.kpiSplit.textContent = `${state.selectedScale} buyers ready`;
    els.kpiWtp.textContent = "—";
    els.kpiWtpDelta.hidden = true;
    els.kpiWtpRange.textContent = "Monthly price ceiling";
    els.kpiTopHook.textContent = "Launch 100 buyers to see why segments convert.";
    els.kpiDealbreaker.textContent = "Recurring blocker across all 10 market segments.";
    els.abBanner.hidden = true;
    els.btnRetest.disabled = true;
    renderPmfBars(computeLiveSegmentStats(state.personas100));
    return;
  }

  const doneBuyers = run.buyers.filter((b) => b.status === "done");
  const buyCount = doneBuyers.filter((b) => b.verdict === "buy").length;
  const maybeCount = doneBuyers.filter((b) => b.verdict === "maybe").length;
  const passCount = doneBuyers.filter((b) => b.verdict === "pass").length;
  const pct =
    run.status === "completed"
      ? run.would_buy_pct
      : doneBuyers.length > 0
        ? Math.round((buyCount / doneBuyers.length) * 100)
        : 0;

  const offset = GAUGE_CIRCUMFERENCE * (1 - pct / 100);
  els.gaugeArc.style.strokeDashoffset = String(offset);
  els.gaugeArc.style.stroke = pct >= 50 ? "var(--bs-buy)" : pct >= 30 ? "var(--bs-maybe)" : "var(--bs-pass)";

  els.kpiWouldBuy.textContent = doneBuyers.length > 0 ? `${pct}%` : "…";
  els.kpiSplit.textContent =
    doneBuyers.length > 0 ? `${buyCount} Yes · ${maybeCount} Maybe · ${passCount} Pass` : `Evaluating ${run.buyer_count} buyers…`;

  const wtpVals = doneBuyers.map((b) => b.wtp_usd).filter((v) => typeof v === "number" && v > 0);
  const avgWtp =
    run.status === "completed"
      ? Math.round(run.avg_wtp_usd)
      : wtpVals.length > 0
        ? Math.round(wtpVals.reduce((a, b) => a + b, 0) / wtpVals.length)
        : 0;
  const minWtp = run.status === "completed" ? Math.round(run.min_wtp_usd) : wtpVals.length ? Math.min(...wtpVals) : 0;
  const maxWtp = run.status === "completed" ? Math.round(run.max_wtp_usd) : wtpVals.length ? Math.max(...wtpVals) : 0;

  els.kpiWtp.textContent = avgWtp > 0 ? `$${avgWtp}/mo` : "—";
  els.kpiWtpRange.textContent = maxWtp > 0 ? `$${minWtp}–$${maxWtp}/mo · Ask ${run.price_label}` : `Target ${run.price_label}`;

  const segStats = run.status === "completed" && run.segment_stats?.length ? run.segment_stats : computeLiveSegmentStats(run.buyers);
  renderPmfBars(segStats);

  els.kpiTopHook.textContent =
    run.top_hook || (doneBuyers.length > 0 ? "Synthesizing top buyer hook…" : "Reading product & value prop…");
  els.kpiDealbreaker.textContent =
    run.top_dealbreaker || (doneBuyers.length > 0 ? "Aggregating objections across 10 segments…" : "Waiting for reactions…");

  // A/B Lift Banner
  if (run.ab_lift) {
    const lift = run.ab_lift;
    const sign = lift.delta_pts >= 0 ? "+" : "";
    const upgraded = (lift.upgraded_to_maybe_ids || []).length;
    els.abBanner.hidden = false;
    els.abLiftHeadline.textContent = `${lift.baseline_would_buy_pct}% → ${lift.new_would_buy_pct}% Would Buy (${sign}${lift.delta_pts} pts)`;
    if (lift.wtp_delta_usd > 0) {
      els.abLiftSub.textContent = `+$${lift.wtp_delta_usd}/mo Avg WTP · ${lift.flipped_to_buy_ids.length} flipped to Buy across ${run.sandboxes_total} VMs in ${fmtSec(run.total_ms)}`;
    } else {
      const extra = upgraded > 0 ? ` · ${upgraded} Pass → Maybe` : "";
      els.abLiftSub.textContent = `${lift.flipped_to_buy_ids.length} flipped to Buy${extra} across ${run.sandboxes_total} VMs in ${fmtSec(run.total_ms)}`;
    }
    els.abFixChip.textContent = `Fix: "${lift.pitch_fix}"`;
    els.abFixChip.title = lift.pitch_fix;

    els.kpiAbDelta.hidden = false;
    els.kpiAbDelta.textContent = `${sign}${lift.delta_pts} pts`;
    els.kpiAbDelta.dataset.neg = String(lift.delta_pts < 0);

    if (lift.wtp_delta_usd > 0) {
      els.kpiWtpDelta.hidden = false;
      els.kpiWtpDelta.textContent = `+$${lift.wtp_delta_usd}`;
      els.kpiWtpDelta.dataset.neg = "false";
    } else {
      els.kpiWtpDelta.hidden = true;
    }
  } else {
    els.abBanner.hidden = true;
    els.kpiAbDelta.hidden = true;
    els.kpiWtpDelta.hidden = true;
  }

  const isDone = run.status === "completed" && info?.missing === 0;
  els.btnRetest.disabled = !isDone;
  els.btnRetestLabel.textContent = isDone ? `Re-Test All ${run.buyer_count} Buyers`
    : run.finished_at ? "Full run required" : `Running ${run.buyer_count} Buyers…`;
  if (run.status === "failed") {
    els.kpiWouldBuy.textContent = "—";
    els.kpiSplit.textContent = "Run failed";
    els.kpiTopHook.textContent = "Unavailable";
    els.kpiDealbreaker.textContent = "Unavailable";
  }
  if (isDone && run.recommended_fix && document.activeElement !== els.inputFix && !els.inputFix.dataset.userEdited) {
    els.inputFix.value = run.recommended_fix;
  }
}

function renderFilterCounts(run) {
  const buyers = run?.buyers || [];
  const buy = buyers.filter((b) => b.verdict === "buy").length;
  const maybe = buyers.filter((b) => b.verdict === "maybe").length;
  const pass = buyers.filter((b) => b.verdict === "pass").length;
  const flipped = buyers.filter(
    (b) => b.flipped_direction === "upgraded_to_buy" || b.flipped_direction === "upgraded_to_maybe",
  ).length;

  els.cntAll.textContent = String(buyers.length || state.selectedScale);
  els.cntBuy.textContent = String(buy);
  els.cntMaybe.textContent = String(maybe);
  els.cntPass.textContent = String(pass);
  els.cntFlipped.textContent = String(flipped);
  els.tabFlipped.hidden = !run?.ab_lift;
  els.feedTabFlipped.hidden = !run?.ab_lift;

  if (els.tabFlipped.hidden && state.activeFilter === "flipped") setFilter("all");
  if (els.feedTabFlipped.hidden && state.activeFeedMode === "flipped") setFeedMode("mix");
}

function setFilter(filter) {
  state.activeFilter = filter;
  for (const btn of els.filterTabs.querySelectorAll("button[data-filter]")) {
    const active = btn.dataset.filter === filter;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  }
  renderStadiumMatrix(state.activeRun);
}

function toggleSegmentFilter(segment) {
  state.activeSegment = state.activeSegment === segment ? null : segment;
  els.btnClearSegment.hidden = !state.activeSegment;
  if (state.activeSegment) {
    els.btnClearSegment.textContent = `${SEGMENT_SHORT[state.activeSegment] || state.activeSegment} ×`;
  }
  renderSummary(state.activeRun);
  renderStadiumMatrix(state.activeRun);
  renderQuoteFeed(state.activeRun);
}

function setFeedMode(mode) {
  state.activeFeedMode = mode;
  for (const btn of els.feedTabs.querySelectorAll("button[data-feed]")) {
    const active = btn.dataset.feed === mode;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  }
  renderQuoteFeed(state.activeRun);
}

function tileMatchesFilter(b) {
  if (state.activeFilter === "all") return true;
  if (state.activeFilter === "flipped") {
    return b.flipped_direction === "upgraded_to_buy" || b.flipped_direction === "upgraded_to_maybe";
  }
  return b.verdict === state.activeFilter;
}

function renderStadiumMatrix(run) {
  const buyers = run
    ? run.buyers
    : state.personas100.map((p) => ({
        buyer_index: p.index,
        persona_id: p.id,
        name: p.name,
        monogram: p.monogram,
        role: p.role,
        short_role: p.short_role,
        context: p.context,
        segment: p.segment,
        avatar_shape: p.avatar_shape,
        avatar_hue: p.avatar_hue,
        status: "pending",
        verdict: null,
        wtp_usd: null,
        reaction: null,
        flipped_direction: null,
      }));

  const scale = run?.buyer_count || buyers.length || 100;
  const colsPerRow = scale === 200 ? 20 : scale === 50 ? 5 : 10;
  els.stadiumTitle.textContent = `${scale}-Buyer Stadium`;

  const bySegment = new Map();
  for (const seg of SEGMENT_ORDER) bySegment.set(seg, []);
  for (const b of buyers) {
    const arr = bySegment.get(b.segment);
    if (arr) arr.push(b);
  }

  const rowsHtml = SEGMENT_ORDER.map((seg) => {
    const list = bySegment.get(seg) || [];
    const done = list.filter((b) => b.status === "done");
    const buys = done.filter((b) => b.verdict === "buy").length;
    const pct = done.length > 0 ? Math.round((buys / done.length) * 100) : null;
    const pctTier = pct === null ? "idle" : pct >= 60 ? "high" : pct >= 30 ? "mid" : "low";
    const dimmed = state.activeSegment && state.activeSegment !== seg;

    const cellsHtml = list
      .map((b) => {
        const isDone = b.status === "done" && b.verdict;
        const matched = tileMatchesFilter(b);
        const popped = state.poppedIndices.has(b.buyer_index);
        const wtpText = b.status === "error" ? "N/A" : isDone
          ? b.verdict === "pass"
            ? "PASS"
            : `$${b.wtp_usd}`
          : b.status === "evaluating"
            ? "…"
            : "—";
        const flipBadge =
          b.flipped_direction === "upgraded_to_buy"
            ? `<span class="tile-flip" title="Flipped to Buy">↑</span>`
            : b.flipped_direction === "upgraded_to_maybe"
              ? `<span class="tile-flip" data-kind="maybe" title="Upgraded to Maybe">↑</span>`
              : "";

        return `
          <button
            type="button"
            class="buyer-tile${matched ? "" : " is-filtered-out"}${popped ? " just-popped" : ""}"
            role="gridcell"
            data-buyer-idx="${b.buyer_index}"
            data-status="${escapeHtml(b.status || "pending")}"
            ${isDone ? `data-verdict="${escapeHtml(b.verdict)}"` : ""}
            aria-label="${escapeHtml(b.name)}, ${escapeHtml(b.role)}: ${escapeHtml(b.verdict || b.status || "pending")}"
          >
            <span class="tile-av">${buildGeometricAvatarSvg(b)}</span>
            <span class="tile-meta">
              <span class="tile-role">${escapeHtml(b.short_role || b.role)}</span>
              <span class="tile-wtp">${escapeHtml(wtpText)}</span>
            </span>
            ${flipBadge}
          </button>
        `;
      })
      .join("");

    return `
      <div class="stadium-row${dimmed ? " is-dimmed" : ""}" role="row">
        <button type="button" class="stadium-row-label" data-segment="${escapeHtml(seg)}" title="Filter ${escapeHtml(seg)}">
          <span class="stadium-row-name">${escapeHtml(SEGMENT_SHORT[seg] || seg)}</span>
          <span class="stadium-row-pct" data-tier="${pctTier}">${pct === null ? `${list.length} VMs` : `${pct}% buy`}</span>
        </button>
        <div class="stadium-cells" data-cols="${colsPerRow}">${cellsHtml}</div>
      </div>
    `;
  }).join("");

  els.stadiumMatrix.innerHTML = rowsHtml;
}

function renderQuoteFeed(run) {
  if (!run) {
    els.quoteFeed.innerHTML = `<div class="b3-well" style="padding:20px 14px">Launch 100 buyers to stream real human reactions across all 10 market segments.</div>`;
    return;
  }

  let pool = run.buyers.filter((b) => b.status === "done" && b.reaction);
  if (state.activeSegment) {
    pool = pool.filter((b) => b.segment === state.activeSegment);
  }

  if (pool.length === 0) {
    els.quoteFeed.innerHTML = `<div class="b3-well" style="padding:20px 14px">${run.finished_at ? "No verdicts available." : "Waiting for buyer reactions…"}</div>`;
    return;
  }

  let picked = [];
  if (state.activeFeedMode === "flipped") {
    picked = pool.filter((b) => b.flipped_direction === "upgraded_to_buy" || b.flipped_direction === "upgraded_to_maybe");
    picked.sort((a, b) => (a.flipped_direction === "upgraded_to_buy" ? -1 : 1) - (b.flipped_direction === "upgraded_to_buy" ? -1 : 1));
  } else if (state.activeFeedMode === "pass") {
    picked = pool.filter((b) => b.verdict === "pass" || b.verdict === "maybe");
  } else {
    // Diverse spotlight mix: prioritize flipped -> buy -> maybe -> pass across distinct segments!
    const seenSegs = new Set();
    const ranked = [...pool].sort((a, b) => {
      const score = (x) =>
        (x.flipped_direction === "upgraded_to_buy" ? 40 : 0) +
        (x.verdict === "buy" ? 20 : x.verdict === "maybe" ? 12 : 8) +
        ((x.reaction?.length || 0) > 25 ? 4 : 0);
      return score(b) - score(a);
    });
    for (const b of ranked) {
      if (!seenSegs.has(b.segment)) {
        seenSegs.add(b.segment);
        picked.push(b);
      }
      if (picked.length >= 10) break;
    }
    if (picked.length < 10) {
      for (const b of ranked) {
        if (!picked.includes(b)) picked.push(b);
        if (picked.length >= 10) break;
      }
    }
  }

  els.quoteFeed.innerHTML = picked
    .slice(0, 12)
    .map((b) => {
      const vLabel = b.verdict === "buy" ? `BUY · $${b.wtp_usd}` : b.verdict === "maybe" ? `MAYBE · $${b.wtp_usd}` : "PASS";
      const flipTag =
        b.flipped_direction === "upgraded_to_buy"
          ? `<span class="flip-pill-sm">↑ BUY</span>`
          : b.flipped_direction === "upgraded_to_maybe"
            ? `<span class="flip-pill-sm" style="background:#d97706">↑ MAYBE</span>`
            : "";
      return `
        <button type="button" class="feed-item" data-buyer-idx="${b.buyer_index}" data-verdict="${escapeHtml(b.verdict)}">
          <div class="feed-item-top">
            <div class="feed-person">
              <span class="feed-av">${buildGeometricAvatarSvg(b)}</span>
              <div class="feed-who">
                <span class="feed-name">${escapeHtml(b.name)}</span>
                <span class="feed-role">${escapeHtml(b.short_role)}</span>
              </div>
            </div>
            <div class="feed-badges">
              ${flipTag}
              <span class="verdict-chip" data-v="${escapeHtml(b.verdict)}">${escapeHtml(vLabel)}</span>
            </div>
          </div>
          <p class="feed-quote">“${escapeHtml(b.reaction)}”</p>
        </button>
      `;
    })
    .join("");
}

function renderInfraProof(run) {
  if (!run) {
    const sc = state.selectedScale;
    els.infraPill.textContent = `${sc + 1} Firecracker microVMs · egress: deny`;
    els.infraMetricsInline.textContent = "Click to inspect real Firecracker VM IDs, pipelined COW waves, & cost";
    els.proofMode.textContent = "—";
    els.proofBoot.textContent = "—";
    els.proofFork.textContent = "—";
    els.proofCleanup.textContent = "—";
    els.proofCost.textContent = "—";
    els.proofScrapeBox.hidden = true;
    els.proofBatches.innerHTML = "";
    els.proofVmTbody.innerHTML = "";
    return;
  }

  const waves = run.fork_batches?.length || Math.ceil(run.buyer_count / 10);
  els.infraPill.textContent = `${run.sandboxes_total} Firecracker VMs · peak ${run.peak_concurrent_vms || 21} active · ${run.sandboxes_cleaned}/${run.sandboxes_total} cleaned`;
  els.infraPill.dataset.tone = run.status === "completed" ? "success" : "brand";
  els.infraMetricsInline.textContent = `${fmtSec(run.total_ms)} wall clock · ${waves}×10 COW waves (avg ${fmtMs(run.fork_ms)}) · ${fmtCost(run.cost_usd)} · ${(run.prompt_tokens + run.completion_tokens).toLocaleString()} tok`;

  els.proofMode.textContent = [run.execution_mode, ...(run.inference?.models || [])].join(" · ");
  els.proofBoot.textContent = `${fmtMs(run.boot_ms)} + ${fmtMs(run.seed_ms)}`;
  els.proofFork.textContent = `${waves} waves · avg ${fmtMs(run.fork_ms)} · peak ${run.peak_concurrent_vms || 21} VMs`;
  els.proofCleanup.textContent = `${run.sandboxes_cleaned}/${run.sandboxes_total} (${fmtMs(run.cleanup_ms)})`;
  els.proofCost.textContent = `${fmtCost(run.cost_usd)} · ${(run.prompt_tokens + run.completion_tokens).toLocaleString()} tok`;

  if (run.scraped_context) {
    els.proofScrapeBox.hidden = false;
    els.proofScrapeMs.textContent = `${run.scraped_context.domain} · ${fmtMs(run.scraped_context.duration_ms)} · ${run.scraped_context.char_count.toLocaleString()} chars`;
    els.proofScrapeText.textContent = `${run.scraped_context.headline} — ${run.scraped_context.summary.slice(0, 260)}`;
  } else {
    els.proofScrapeBox.hidden = true;
  }

  els.proofBatches.innerHTML = (run.fork_batches || [])
    .map((batch) => {
      const st = (batch.server_timing || []).map((t) => `${t.name}=${t.dur_ms}ms`).join(" ");
      return `<span class="batch-chip">Wave #${batch.batch} (${batch.count} VMs): ${fmtMs(batch.duration_ms)}${st ? ` · ${escapeHtml(st)}` : ""}</span>`;
    })
    .join("");

  els.proofVmTbody.innerHTML = run.buyers
    .map(
      (b) => `
      <tr>
        <td class="mono">${b.buyer_index + 1}</td>
        <td><strong>${escapeHtml(b.name)}</strong> <span style="color:var(--app-stext)">(${escapeHtml(b.short_role)})</span></td>
        <td>${escapeHtml(SEGMENT_SHORT[b.segment] || b.segment)}</td>
        <td class="mono">${escapeHtml(b.sandbox_id || "—")}</td>
        <td class="mono">${b.vm_metrics?.egress_denied ? "deny ✓" : "deny"}</td>
        <td class="mono">${fmtMs(b.exec_ms)}</td>
        <td class="mono">${fmtMs(b.infer_ms)}</td>
        <td class="mono">${b.verdict ? `${b.verdict.toUpperCase()} · $${b.wtp_usd}` : "—"}</td>
      </tr>
    `,
    )
    .join("");
}

function renderHeaderStatus(run) {
  if (!run) {
    els.runtimeStatus.dataset.tone = "live";
    els.runtimeLabel.textContent = `Ready · ${state.selectedScale} buyers`;
    els.targetBadge.textContent = "Pick a startup or paste a pitch";
    els.targetBadge.dataset.tone = "quiet";
    els.waveTelemetry.textContent = `${Math.ceil(state.selectedScale / 10)}×10 COW waves · ${state.selectedScale + 1} VMs`;
    return;
  }

  const waves = run.fork_batches?.length || Math.ceil(run.buyer_count / 10);
  els.brandSubtitle.textContent = `${run.buyer_count} AI buyer personas`;
  els.targetBadge.textContent = run.pitch_fix
    ? `${run.target_label} · A/B Fix`
    : `${run.target_label} · ${run.price_label}`;
  els.targetBadge.dataset.tone = run.pitch_fix ? "success" : "brand";

  if (run.status === "completed") {
    els.runtimeStatus.dataset.tone = run.inference?.verified ? "live" : "warning";
    els.runtimeLabel.textContent = `Done in ${fmtSec(run.total_ms)} · ${run.sandboxes_cleaned}/${run.sandboxes_total} VMs cleaned`;
    els.waveTelemetry.textContent = `${waves}×10 COW waves · avg ${fmtMs(run.fork_ms)} · peak ${run.peak_concurrent_vms || 21} VMs`;
    els.btnLaunch.disabled = false;
    els.btnLaunchLabel.textContent = `Unleash ${state.selectedScale} Buyers`;
  } else if (run.status === "failed") {
    els.runtimeStatus.dataset.tone = "error";
    els.runtimeLabel.textContent = "Run failed";
    els.btnLaunch.disabled = false;
    els.btnLaunchLabel.textContent = `Unleash ${state.selectedScale} Buyers`;
  } else {
    const done = run.buyers.filter((b) => b.status === "done").length;
    els.runtimeStatus.dataset.tone = "warning";
    els.runtimeLabel.textContent = `${state.liveSpawned || 1}/${run.buyer_count + 1} VMs · ${done}/${run.buyer_count} buyers`;
    els.waveTelemetry.textContent = `Pipelining ${waves}×10 waves · peak ${state.livePeakVms || 21} active`;
    els.btnLaunch.disabled = true;
    els.btnLaunchLabel.textContent = `Live (${done}/${run.buyer_count})…`;
    els.btnRetest.disabled = true;
  }
}

function scheduleLiveRender() {
  if (state.renderQueued) return;
  state.renderQueued = true;
  requestAnimationFrame(() => {
    state.renderQueued = false;
    if (!state.activeRun) return;
    renderHeaderStatus(state.activeRun);
    renderSummary(state.activeRun);
    renderFilterCounts(state.activeRun);
    renderStadiumMatrix(state.activeRun);
    renderQuoteFeed(state.activeRun);
  });
}

function renderAll(run) {
  renderHeaderStatus(run);
  renderSummary(run);
  renderFilterCounts(run);
  renderStadiumMatrix(run);
  renderQuoteFeed(run);
  renderInfraProof(run);
  if (!run || run.status === "completed" || run.status === "failed") {
    stopRaceLoop();
    renderSpeedRace(run);
  }
}

/* ── Snappy Hover Preview Tooltip ─────────────────────────────────────────── */
function showTileTooltip(tileEl, buyer) {
  const isDone = buyer.status === "done" && buyer.verdict;
  const vLabel = isDone
    ? buyer.verdict === "buy"
      ? `BUY · $${buyer.wtp_usd}/mo`
      : buyer.verdict === "maybe"
        ? `MAYBE · $${buyer.wtp_usd}/mo`
        : "PASS"
    : buyer.status === "evaluating"
      ? "Evaluating in microVM…"
      : buyer.status === "error" ? "No response" : "Standby";

  const flipNote =
    buyer.flipped_direction === "upgraded_to_buy"
      ? ` · ↑ Flipped ${buyer.prev_verdict?.toUpperCase()}→BUY`
      : buyer.flipped_direction === "upgraded_to_maybe"
        ? ` · ↑ Upgraded PASS→MAYBE`
        : "";

  els.tileTooltip.innerHTML = `
    <div class="tt-head">
      <div>
        <div class="tt-name">${escapeHtml(buyer.name)}</div>
        <div class="tt-sub">${escapeHtml(buyer.role)} · ${escapeHtml(buyer.context)}</div>
      </div>
      <span class="verdict-chip" data-v="${escapeHtml(buyer.verdict || "idle")}">${escapeHtml(vLabel)}</span>
    </div>
    <p class="tt-quote">${escapeHtml(buyer.reaction ? `“${buyer.reaction}”` : "Click to inspect full buyer profile")}</p>
    <div class="tt-foot">${escapeHtml(buyer.sandbox_id || "firecracker-vm")}${escapeHtml(flipNote)}</div>
  `;

  els.tileTooltip.hidden = false;
  const r = tileEl.getBoundingClientRect();
  const tw = 268;
  const th = els.tileTooltip.offsetHeight || 105;
  let left = r.left + r.width / 2 - tw / 2;
  left = Math.max(10, Math.min(window.innerWidth - tw - 10, left));
  let top = r.top - th - 8;
  if (top < 10) top = r.bottom + 8;
  els.tileTooltip.style.left = `${Math.round(left)}px`;
  els.tileTooltip.style.top = `${Math.round(top)}px`;
}

function hideTileTooltip() {
  els.tileTooltip.hidden = true;
}

/* ── Buyer Deep-Dive Modal (<dialog>) ─────────────────────────────────────── */
function openBuyerInspector(buyerIndex) {
  hideTileTooltip();
  const run = state.activeRun;
  if (!run) return;
  const buyer = run.buyers.find((b) => b.buyer_index === buyerIndex);
  if (!buyer) return;

  els.dlgAvatar.innerHTML = buildGeometricAvatarSvg(buyer);
  els.dlgBuyerName.textContent = buyer.name;
  els.dlgBuyerRole.textContent = `${buyer.role} · ${buyer.context} · ${buyer.segment}`;

  const verdict = buyer.verdict || buyer.status;
  els.dlgVerdictPill.textContent =
    verdict === "buy" ? "Would Buy" : verdict === "maybe" ? "Maybe" : verdict === "pass" ? "Pass" : verdict === "error" ? "No response" : "Evaluating…";
  els.dlgVerdictPill.dataset.tone =
    verdict === "buy" ? "success" : verdict === "maybe" ? "warning" : verdict === "pass" ? "error" : "brand";

  els.dlgWtp.textContent = typeof buyer.wtp_usd === "number" ? `Willing to pay $${buyer.wtp_usd}/mo` : "";

  if (buyer.flipped_direction === "upgraded_to_buy" || buyer.flipped_direction === "upgraded_to_maybe") {
    els.dlgFlipPill.hidden = false;
    els.dlgFlipPill.textContent = `Flipped ${buyer.prev_verdict?.toUpperCase()} → ${verdict.toUpperCase()}`;
  } else {
    els.dlgFlipPill.hidden = true;
  }

  els.dlgReaction.textContent = buyer.error_message || (buyer.reaction ? `“${buyer.reaction}”` : "Waiting for buyer reaction…");
  const bullets = buyer.bullets || [];
  els.dlgBullets.innerHTML = bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("");
  els.dlgDealbreaker.textContent = buyer.dealbreaker || "None";
  els.dlgFix.textContent = buyer.suggested_fix || "—";

  const metrics = buyer.vm_metrics;
  if (metrics) {
    els.dlgRoi.textContent = `ROI ${metrics.roi_score}/100 · Payback ${metrics.payback_months} mo`;
    els.dlgElasticity.innerHTML = (metrics.elasticity || [])
      .map(
        (pt) => `
        <div class="elast-col">
          <div class="elast-bar-track">
            <div class="elast-bar-fill" style="height: ${Math.max(12, Math.round((pt.buy_probability / 100) * 34))}px; opacity: ${(0.35 + (pt.buy_probability / 100) * 0.65).toFixed(2)}"></div>
          </div>
          <span class="elast-pct">${pt.buy_probability}%</span>
          <span class="elast-price">$${pt.price_usd}</span>
        </div>
      `,
      )
      .join("");
  } else {
    els.dlgRoi.textContent = "";
    els.dlgElasticity.innerHTML = "";
  }

  els.dlgVmId.textContent = buyer.sandbox_id || "pending";
  els.dlgVmTiming.textContent = `egress: deny · VM exec ${fmtMs(buyer.exec_ms)} · infer ${fmtMs(buyer.infer_ms)}`;
  els.buyerDialog.showModal();
}

/* ── History Modal ────────────────────────────────────────────────────────── */
function renderHistoryModal() {
  els.historyCount.textContent = String(state.runs.length);
  if (state.runs.length === 0) {
    els.historyList.innerHTML = `<div class="b3-well">No saved runs yet. Launch a 100-buyer test above.</div>`;
    return;
  }
  els.historyList.innerHTML = state.runs
    .map((r) => {
      const isCurrent = state.activeRun?.id === r.id;
      const liftTag =
        typeof r.ab_delta_pts === "number"
          ? `<span class="b3-pill" data-tone="${r.ab_delta_pts >= 0 ? "success" : "error"}">${r.ab_delta_pts >= 0 ? "+" : ""}${r.ab_delta_pts} pts</span>`
          : "";
      return `
        <button type="button" class="history-item${isCurrent ? " active" : ""}" data-run-id="${escapeHtml(r.id)}">
          <div class="history-item-main">
            <span class="history-item-title">${escapeHtml(r.target_label)} · ${r.buyer_count} Buyers${r.pitch_fix ? ` · Fix: ${escapeHtml(r.pitch_fix)}` : ""}</span>
            <span class="history-item-sub tabular-nums">${r.would_buy_pct}% Would Buy (${r.would_buy_count}Y/${r.maybe_count}M/${r.pass_count}P) · Avg $${Math.round(r.avg_wtp_usd)}/mo · ${fmtSec(r.total_ms)} · ${r.sandboxes_cleaned}/${r.sandboxes_total} VMs · ${fmtCost(r.cost_usd)}</span>
          </div>
          <div class="history-item-right">
            ${liftTag}
            <span class="b3-pill" data-tone="${r.status === "completed" ? "success" : r.status === "failed" ? "error" : "brand"}">${escapeHtml(r.status)}</span>
          </div>
        </button>
      `;
    })
    .join("");
}

/* ── Live SSE Subscription ────────────────────────────────────────────────── */
function closeSse() {
  if (state.eventSource) {
    state.eventSource.close();
    state.eventSource = null;
  }
}

function subscribeToRun(runId) {
  closeSse();
  state.liveSpawned = 1;
  state.livePeakVms = 1;
  const es = new EventSource(`/api/runs/${encodeURIComponent(runId)}/events`);
  state.eventSource = es;

  es.addEventListener("snapshot", (ev) => {
    const data = JSON.parse(ev.data);
    if (data.payload?.run) {
      state.activeRun = data.payload.run;
      renderAll(state.activeRun);
      if (state.activeRun.status !== "completed" && state.activeRun.status !== "failed") {
        startRaceLoop(state.activeRun);
      }
    }
  });

  es.addEventListener("scrape_done", (ev) => {
    const data = JSON.parse(ev.data);
    if (!state.activeRun) return;
    state.activeRun.scraped_context = data.payload?.scraped || null;
    if (data.payload?.scraped?.detected_price && state.activeRun.price_label === "Auto") {
      state.activeRun.price_label = data.payload.scraped.detected_price;
    }
    renderHeaderStatus(state.activeRun);
  });

  es.addEventListener("wave_forked", (ev) => {
    const data = JSON.parse(ev.data);
    if (!state.activeRun) return;
    state.liveSpawned = data.payload?.spawned_so_far || state.liveSpawned;
    state.livePeakVms = data.payload?.peak_concurrent_vms || state.livePeakVms;
    const startIdx = data.payload?.start_index ?? 0;
    const ids = data.payload?.sandbox_ids || [];
    for (let i = 0; i < ids.length; i += 1) {
      const b = state.activeRun.buyers[startIdx + i];
      if (b && b.status === "pending") {
        b.sandbox_id = ids[i];
        b.status = "evaluating";
      }
    }
    scheduleLiveRender();
  });

  es.addEventListener("buyer_done", (ev) => {
    const data = JSON.parse(ev.data);
    const updated = data.payload?.buyer;
    if (!state.activeRun || !updated) return;
    if (data.payload?.spawned_so_far) state.liveSpawned = data.payload.spawned_so_far;
    if (data.payload?.peak_concurrent_vms) state.livePeakVms = data.payload.peak_concurrent_vms;
    state.activeRun.buyers[updated.buyer_index] = updated;
    state.poppedIndices.add(updated.buyer_index);
    setTimeout(() => state.poppedIndices.delete(updated.buyer_index), 320);
    scheduleLiveRender();
  });

  es.addEventListener("synthesis_done", (ev) => {
    const data = JSON.parse(ev.data);
    if (!state.activeRun) return;
    Object.assign(state.activeRun, {
      would_buy_count: data.payload?.would_buy_count,
      maybe_count: data.payload?.maybe_count,
      pass_count: data.payload?.pass_count,
      would_buy_pct: data.payload?.would_buy_pct,
      avg_wtp_usd: data.payload?.avg_wtp_usd,
      min_wtp_usd: data.payload?.min_wtp_usd,
      max_wtp_usd: data.payload?.max_wtp_usd,
      segment_stats: data.payload?.segment_stats || [],
      top_hook: data.payload?.top_hook,
      top_dealbreaker: data.payload?.top_dealbreaker,
      recommended_fix: data.payload?.recommended_fix,
      ab_lift: data.payload?.ab_lift ?? null,
    });
    renderSummary(state.activeRun);
  });

  es.addEventListener("run_complete", (ev) => {
    const data = JSON.parse(ev.data);
    closeSse();
    stopRaceLoop();
    if (data.payload?.run) {
      state.activeRun = data.payload.run;
      els.inputFix.dataset.userEdited = "";
      renderAll(state.activeRun);
      void refreshRunsList();
    }
  });

  es.addEventListener("run_error", (ev) => {
    const data = JSON.parse(ev.data);
    closeSse();
    stopRaceLoop();
    if (data.payload?.run) state.activeRun = data.payload.run;
    if (state.activeRun) {
      state.activeRun.status = "failed";
      state.activeRun.error_message = data.payload?.error || "Run failed";
      renderAll(state.activeRun);
    }
    els.runtimeLabel.textContent = `Error: ${data.payload?.error || "Run failed"}`;
  });

  es.onerror = () => {
    if (state.activeRun && (state.activeRun.status === "completed" || state.activeRun.status === "failed")) {
      closeSse();
    }
  };
}

/* ── API Actions ──────────────────────────────────────────────────────────── */
async function refreshRunsList() {
  try {
    const res = await fetch("/api/runs?limit=30");
    if (!res.ok) return;
    const data = await res.json();
    state.runs = data.runs || [];
    els.historyCount.textContent = String(state.runs.length);
  } catch (_) {}
}

async function loadRunById(runId) {
  closeSse();
  stopRaceLoop();
  state.activeSegment = null;
  els.btnClearSegment.hidden = true;
  const res = await fetch(`/api/runs/${encodeURIComponent(runId)}`);
  if (!res.ok) return;
  const data = await res.json();
  if (!data.run) return;
  state.activeRun = data.run;
  els.inputTarget.value = data.run.raw_input;
  els.inputPrice.value = data.run.price_label === "Auto" ? "" : String(data.run.reference_price_usd);
  els.inputFix.dataset.userEdited = "";
  setScale(data.run.buyer_count || 100);
  updateActivePresetHighlight(data.run.preset_id);
  renderAll(state.activeRun);
  if (data.run.status !== "completed" && data.run.status !== "failed") {
    subscribeToRun(data.run.id);
    startRaceLoop(data.run);
  }
}

async function launchNewRun(payload) {
  closeSse();
  stopRaceLoop();
  hideTileTooltip();
  state.activeSegment = null;
  els.btnClearSegment.hidden = true;
  els.inputFix.dataset.userEdited = "";
  els.btnLaunch.disabled = true;
  els.btnRetest.disabled = true;

  const res = await fetch("/api/runs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, buyer_count: state.selectedScale }),
  });
  const data = await res.json();
  if (!res.ok) {
    els.btnLaunch.disabled = false;
    els.runtimeStatus.dataset.tone = "error";
    els.runtimeLabel.textContent = data.detail || "Could not start run";
    return;
  }

  state.activeRun = data.run;
  setFilter("all");
  renderAll(state.activeRun);
  startRaceLoop(state.activeRun);
  subscribeToRun(data.run.id);
  void refreshRunsList();
}

async function launchRetestRun(parentRunId, pitchFix) {
  closeSse();
  stopRaceLoop();
  hideTileTooltip();
  els.btnLaunch.disabled = true;
  els.btnRetest.disabled = true;
  els.btnRetestLabel.textContent = `Re-Testing ${state.activeRun?.buyer_count || 100} Buyers…`;

  const res = await fetch(`/api/runs/${encodeURIComponent(parentRunId)}/retest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pitch_fix: pitchFix }),
  });
  const data = await res.json();
  if (!res.ok) {
    els.btnLaunch.disabled = false;
    els.btnRetest.disabled = false;
    els.runtimeStatus.dataset.tone = "error";
    els.runtimeLabel.textContent = data.detail || "Could not start A/B re-test";
    return;
  }

  state.activeRun = data.run;
  setFilter("all");
  renderAll(state.activeRun);
  startRaceLoop(state.activeRun);
  subscribeToRun(data.run.id);
  void refreshRunsList();
}

/* ── Event Bindings & Bootstrap ───────────────────────────────────────────── */
function bindEvents() {
  els.scalePicker.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-scale]");
    if (!btn) return;
    const sc = Number(btn.dataset.scale);
    if (sc === 50 || sc === 100 || sc === 200) {
      setScale(sc);
      if (!state.activeRun) renderSpeedRace(null);
    }
  });

  els.presetChips.addEventListener("click", (e) => {
    const btn = e.target.closest(".preset-chip");
    if (!btn) return;
    const preset = state.presets.find((p) => p.id === btn.dataset.presetId);
    if (!preset) return;
    els.inputTarget.value = preset.input;
    els.inputPrice.value = String(preset.reference_price_usd);
    updateActivePresetHighlight(preset.id);
    void launchNewRun({
      input: preset.input,
      preset_id: preset.id,
      price_usd: preset.reference_price_usd,
      price_label: preset.price_label,
    });
  });

  els.pitchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const raw = els.inputTarget.value.trim();
    if (!raw) { els.inputTarget.focus(); return; }
    const rawPrice = els.inputPrice.value.replace(/[^0-9.]/g, "");
    const priceUsd = rawPrice ? Number.parseFloat(rawPrice) : null;
    const matchingPreset = state.presets.find((p) => p.input.toLowerCase() === raw.toLowerCase());
    updateActivePresetHighlight(matchingPreset?.id ?? null);
    void launchNewRun({
      input: raw,
      preset_id: matchingPreset?.id ?? null,
      ...(priceUsd && Number.isFinite(priceUsd) && priceUsd > 0 ? { price_usd: priceUsd } : {}),
    });
  });

  els.inputFix.addEventListener("input", () => { els.inputFix.dataset.userEdited = "1"; });

  els.retestForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!state.activeRun || state.activeRun.status !== "completed" || els.btnRetest.disabled) return;
    const fix = els.inputFix.value.trim();
    if (fix.length < 4) { els.inputFix.focus(); return; }
    void launchRetestRun(state.activeRun.id, fix);
  });

  els.btnViewBaseline.addEventListener("click", () => {
    if (state.activeRun?.parent_run_id) void loadRunById(state.activeRun.parent_run_id);
  });

  els.filterTabs.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-filter]");
    if (btn) setFilter(btn.dataset.filter);
  });

  els.feedTabs.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-feed]");
    if (btn) setFeedMode(btn.dataset.feed);
  });

  els.pmfBars.addEventListener("click", (e) => {
    const row = e.target.closest(".pmf-row");
    if (row?.dataset.segment) toggleSegmentFilter(row.dataset.segment);
  });

  els.btnClearSegment.addEventListener("click", () => {
    if (state.activeSegment) toggleSegmentFilter(state.activeSegment);
  });

  els.stadiumMatrix.addEventListener("click", (e) => {
    const segBtn = e.target.closest(".stadium-row-label");
    if (segBtn?.dataset.segment) {
      toggleSegmentFilter(segBtn.dataset.segment);
      return;
    }
    const tile = e.target.closest(".buyer-tile");
    if (!tile) return;
    const idx = Number.parseInt(tile.dataset.buyerIdx, 10);
    if (Number.isFinite(idx)) openBuyerInspector(idx);
  });

  els.stadiumMatrix.addEventListener("pointerover", (e) => {
    const tile = e.target.closest(".buyer-tile");
    if (!tile || !state.activeRun) return;
    const idx = Number.parseInt(tile.dataset.buyerIdx, 10);
    const buyer = state.activeRun.buyers[idx];
    if (buyer) showTileTooltip(tile, buyer);
  });

  els.stadiumMatrix.addEventListener("pointerout", (e) => {
    if (!e.relatedTarget || !els.stadiumMatrix.contains(e.relatedTarget) || !e.relatedTarget.closest?.(".buyer-tile")) {
      hideTileTooltip();
    }
  });

  els.quoteFeed.addEventListener("click", (e) => {
    const item = e.target.closest(".feed-item");
    if (!item) return;
    const idx = Number.parseInt(item.dataset.buyerIdx, 10);
    if (Number.isFinite(idx)) openBuyerInspector(idx);
  });

  els.btnHistory.addEventListener("click", async () => {
    await refreshRunsList();
    renderHistoryModal();
    els.historyDialog.showModal();
  });

  els.historyList.addEventListener("click", (e) => {
    const item = e.target.closest(".history-item");
    if (!item) return;
    els.historyDialog.close();
    void loadRunById(item.dataset.runId);
  });
}

async function bootstrap() {
  initThemeToggle();
  installDialogLightDismissFallback();
  bindEvents();

  const [presetsRes, runsRes] = await Promise.all([fetch("/api/presets"), fetch("/api/runs?limit=30")]);
  if (presetsRes.ok) {
    const data = await presetsRes.json();
    state.presets = data.presets || [];
    state.personas100 = data.personas || [];
    state.legacyBaselines = data.legacy_baselines || {};
    renderPresets();
  }
  if (runsRes.ok) {
    const data = await runsRes.json();
    state.runs = data.runs || [];
    els.historyCount.textContent = String(state.runs.length);
  }

  setScale(100);
  const bestRun = state.runs.find((r) => r.status === "completed") || state.runs[0] || null;
  if (bestRun) {
    await loadRunById(bestRun.id);
  } else {
    els.inputTarget.value = state.presets[0]?.input || "linear.app";
    els.inputPrice.value = String(state.presets[0]?.reference_price_usd || 10);
    updateActivePresetHighlight(state.presets[0]?.id || "linear");
    renderAll(null);
  }
}

void bootstrap();
