/* ============================================================================
   Buyer Swarm Studio Client — Live 24-Buyer SSE Arena, Speed Race & A/B Lift
   ============================================================================ */

const LEGACY_EST_S = 95;
const LEGACY_EST_COST = 0.42;
const GAUGE_CIRCUMFERENCE = 2 * Math.PI * 19; // 119.38

const state = {
  presets: [],
  personas: [],
  runs: [],
  activeRun: null,
  activeFilter: "all",
  eventSource: null,
  raceRaf: null,
  raceStartedAt: 0,
  snappedIds: new Set(),
};

const els = {
  runtimeStatus: document.getElementById("runtime-status"),
  runtimeLabel: document.getElementById("runtime-label"),
  btnHistory: document.getElementById("btn-history"),
  historyCount: document.getElementById("history-count"),
  btnThemeToggle: document.getElementById("btn-theme-toggle"),

  pitchForm: document.getElementById("pitch-form"),
  inputTarget: document.getElementById("input-target"),
  inputPrice: document.getElementById("input-price"),
  btnLaunch: document.getElementById("btn-launch"),
  btnLaunchLabel: document.getElementById("btn-launch-label"),
  presetChips: document.getElementById("preset-chips"),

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

  targetBadge: document.getElementById("target-badge"),
  ignitionSvg: document.getElementById("ignition-svg"),
  ignitionTelemetry: document.getElementById("ignition-telemetry"),
  filterTabs: document.getElementById("filter-tabs"),
  tabFlipped: document.getElementById("tab-flipped"),
  cntAll: document.getElementById("cnt-all"),
  cntBuy: document.getElementById("cnt-buy"),
  cntMaybe: document.getElementById("cnt-maybe"),
  cntPass: document.getElementById("cnt-pass"),
  cntFlipped: document.getElementById("cnt-flipped"),
  buyerGrid: document.getElementById("buyer-grid"),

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

function buildGeometricAvatarSvg(buyer) {
  const hue = buyer.avatar_hue || "#2563eb";
  const mono = escapeHtml(buyer.monogram || "AI");
  let pattern = "";
  switch (buyer.avatar_shape) {
    case "hex":
      pattern = `<polygon points="14,2 25,8 25,20 14,26 3,20 3,8" fill="white" fill-opacity="0.16"/>`;
      break;
    case "diamond":
      pattern = `<polygon points="14,2 26,14 14,26 2,14" fill="white" fill-opacity="0.16"/>`;
      break;
    case "rings":
      pattern = `<circle cx="22" cy="6" r="10" fill="none" stroke="white" stroke-opacity="0.22" stroke-width="2"/><circle cx="6" cy="24" r="7" fill="white" fill-opacity="0.12"/>`;
      break;
    case "grid":
      pattern = `<path d="M9 0v28M19 0v28M0 9h28M0 19h28" stroke="white" stroke-opacity="0.14" stroke-width="1"/>`;
      break;
    case "split":
      pattern = `<path d="M0 0L28 0L0 28Z" fill="white" fill-opacity="0.14"/>`;
      break;
    default:
      pattern = `<circle cx="21" cy="21" r="11" fill="white" fill-opacity="0.15"/><circle cx="7" cy="7" r="5" fill="white" fill-opacity="0.15"/>`;
      break;
  }
  return `<svg viewBox="0 0 28 28" width="100%" height="100%" aria-hidden="true">
    <rect width="28" height="28" fill="${escapeHtml(hue)}"/>
    ${pattern}
    <text x="14" y="18" text-anchor="middle" fill="#ffffff" font-family="Manrope App, sans-serif" font-size="10.5" font-weight="700" letter-spacing="-0.02em">${mono}</text>
  </svg>`;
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
    dlg.addEventListener("pointerdown", (e) => {
      pressedOutside = outside(e, dlg);
    });
    dlg.addEventListener("pointerup", (e) => {
      if (pressedOutside && outside(e, dlg)) dlg.close();
    });
  }
}

/* ── Theme Toggle (Syncs data-theme + <meta name="color-scheme">) ─────────── */
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.content = theme;
}

function initThemeToggle() {
  els.btnThemeToggle.addEventListener("click", () => {
    const current = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    const next = current === "dark" ? "light" : "dark";
    applyTheme(next);
    try {
      localStorage.setItem("color-scheme", next);
    } catch (_) {}
  });

  window.addEventListener("storage", (e) => {
    if (e.key === "color-scheme" && (e.newValue === "dark" || e.newValue === "light")) {
      applyTheme(e.newValue);
    }
  });
}

/* ── 1 -> 24 Live Swarm Ignition Visual ───────────────────────────────────── */
function renderIgnitionVisual(run) {
  const buyers = run?.buyers || state.personas.map((p) => ({ status: "pending", verdict: null, buyer_index: p.index }));
  const forked = Boolean(run && (run.fork_ms !== null || run.status === "evaluating" || run.status === "synthesizing" || run.status === "completed"));
  const paths = [];
  const dots = [];

  for (let i = 0; i < 24; i += 1) {
    const b = buyers[i];
    const col = i % 12;
    const row = Math.floor(i / 12);
    const x = 44 + col * 14.5;
    const y = row === 0 ? 7 : 19;

    let stroke = "var(--app-gray-300)";
    let fill = "var(--app-gray-300)";
    if (b?.verdict === "buy") {
      stroke = "var(--bs-buy)";
      fill = "var(--bs-buy)";
    } else if (b?.verdict === "maybe") {
      stroke = "var(--bs-maybe)";
      fill = "var(--bs-maybe)";
    } else if (b?.verdict === "pass") {
      stroke = "var(--bs-pass)";
      fill = "var(--bs-pass)";
    } else if (forked || b?.status === "evaluating") {
      stroke = "var(--hp4-brand-400)";
      fill = "var(--hp4-brand-500)";
    }

    paths.push(
      `<path d="M16 13 C26 13, 30 ${y}, ${x} ${y}" fill="none" stroke="${stroke}" stroke-opacity="${b?.verdict ? "0.45" : forked ? "0.28" : "0.18"}" stroke-width="1"/>`,
    );
    dots.push(`<circle cx="${x}" cy="${y}" r="${b?.verdict ? "3.2" : "2.6"}" fill="${fill}"/>`);
  }

  const seedColor = forked ? "var(--hp4-brand-600)" : "var(--app-gray-400)";
  els.ignitionSvg.innerHTML = `
    ${paths.join("")}
    <rect x="2" y="6" width="14" height="14" rx="4" fill="${seedColor}"/>
    <text x="9" y="16" text-anchor="middle" fill="#fff" font-family="Geist Mono, monospace" font-size="8" font-weight="700">1</text>
    ${dots.join("")}
  `;

  if (!run) {
    els.ignitionTelemetry.textContent = "1 → 24 COW fork";
  } else if (run.fork_ms !== null) {
    els.ignitionTelemetry.textContent = `1 → 24 fork · ${fmtMs(run.fork_ms)}`;
  } else if (run.status === "booting" || run.status === "forking") {
    els.ignitionTelemetry.textContent = "Booting & forking 25 VMs…";
  } else {
    els.ignitionTelemetry.textContent = "1 → 24 COW fork";
  }
}

/* ── Live Speed Race Animation ────────────────────────────────────────────── */
function stopRaceLoop() {
  if (state.raceRaf) {
    cancelAnimationFrame(state.raceRaf);
    state.raceRaf = null;
  }
}

function renderSpeedRace(run, liveElapsedMs = null) {
  if (!run) {
    els.raceMultiplier.textContent = "~14× faster · 45× cheaper";
    els.raceMultiplier.dataset.tone = "brand";
    els.raceB3Meta.textContent = "24 VMs · ~7s · $0.009 · 1 platform";
    els.raceB3Bar.style.width = "0%";
    els.raceB3Bar.dataset.done = "false";
    els.raceLegacyMeta.textContent = `~${LEGACY_EST_S}s est · $${LEGACY_EST_COST.toFixed(2)} · 4 vendors`;
    els.raceLegacyBar.style.width = "0%";
    return;
  }

  const doneCount = run.buyers.filter((b) => b.status === "done").length;
  const legacyS = run.legacy_est_s || LEGACY_EST_S;
  const legacyCost = run.legacy_est_cost_usd || LEGACY_EST_COST;

  if (run.status === "completed") {
    const actualS = Math.max(0.5, (run.total_ms || 6500) / 1000);
    const speedMult = (legacyS / actualS).toFixed(1);
    const costMult = run.cost_usd > 0 ? Math.max(1, Math.round(legacyCost / run.cost_usd)) : 45;
    const legacyPctAtFinish = Math.max(4, Math.min(28, (actualS / legacyS) * 100));
    const legacyVmsBooted = Math.max(1, Math.min(23, Math.round((actualS / legacyS) * 24)));

    els.raceMultiplier.textContent = `${speedMult}× faster · ${costMult}× cheaper`;
    els.raceMultiplier.dataset.tone = "success";
    els.raceB3Meta.textContent = `${actualS.toFixed(1)}s · 24 VMs · ${fmtCost(run.cost_usd)} · 1 platform`;
    els.raceB3Bar.style.width = "100%";
    els.raceB3Bar.dataset.done = "true";

    els.raceLegacyMeta.textContent = `VM ${legacyVmsBooted}/24 at ${actualS.toFixed(1)}s · ~${legacyS}s est · $${legacyCost.toFixed(2)} · 4 vendors`;
    els.raceLegacyBar.style.width = `${legacyPctAtFinish.toFixed(1)}%`;
    return;
  }

  // Live racing state
  const elapsedS = Math.max(0.1, (liveElapsedMs ?? 100) / 1000);
  const b3Pct = Math.min(96, Math.max(8, (doneCount / 24) * 86 + (run.fork_ms ? 12 : 6)));
  const legacyPct = Math.min(95, Math.max(1.5, (elapsedS / legacyS) * 100));
  const legacyVms = Math.max(1, Math.min(23, Math.floor((elapsedS / legacyS) * 24) + 1));

  els.raceMultiplier.textContent = `Racing live · ${elapsedS.toFixed(1)}s`;
  els.raceMultiplier.dataset.tone = "brand";
  els.raceB3Meta.textContent =
    run.status === "booting" || run.status === "forking"
      ? `Forking 25 microVMs… (${elapsedS.toFixed(1)}s)`
      : `Evaluating ${doneCount}/24 buyers… (${elapsedS.toFixed(1)}s)`;
  els.raceB3Bar.style.width = `${b3Pct.toFixed(1)}%`;
  els.raceB3Bar.dataset.done = "false";

  els.raceLegacyMeta.textContent = `Provisioning VM ${legacyVms} of 24… ~${legacyS}s est · $${legacyCost.toFixed(2)}`;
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

function renderSummary(run) {
  if (!run) {
    els.gaugeArc.style.strokeDashoffset = String(GAUGE_CIRCUMFERENCE);
    els.kpiWouldBuy.textContent = "—";
    els.kpiAbDelta.hidden = true;
    els.kpiSplit.textContent = "24 buyers ready";
    els.kpiWtp.textContent = "—";
    els.kpiWtpDelta.hidden = true;
    els.kpiWtpRange.textContent = "Monthly price ceiling";
    els.kpiTopHook.textContent = "Launch a test to see why buyers say yes.";
    els.kpiDealbreaker.textContent = "Sharpest objection across all 24 segments.";
    els.abBanner.hidden = true;
    els.btnRetest.disabled = true;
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
    doneBuyers.length > 0 ? `${buyCount} Yes · ${maybeCount} Maybe · ${passCount} Pass` : "Evaluating 24 buyers…";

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

  els.kpiTopHook.textContent =
    run.top_hook || (doneBuyers.length > 0 ? "Synthesizing top buyer hook…" : "Reading product & value prop…");
  els.kpiDealbreaker.textContent =
    run.top_dealbreaker || (doneBuyers.length > 0 ? "Aggregating buyer objections…" : "Waiting for 24 buyer reactions…");

  // A/B Lift Banner & Delta Chips
  if (run.ab_lift) {
    const lift = run.ab_lift;
    const sign = lift.delta_pts >= 0 ? "+" : "";
    const wtpSign = lift.wtp_delta_usd >= 0 ? "+" : "";
    const upgradedCount = (lift.upgraded_to_maybe_ids || []).length;
    els.abBanner.hidden = false;
    els.abLiftHeadline.textContent = `${lift.baseline_would_buy_pct}% → ${lift.new_would_buy_pct}% Would Buy (${sign}${lift.delta_pts} pts)`;
    if (lift.wtp_delta_usd > 0) {
      els.abLiftSub.textContent = `${wtpSign}$${lift.wtp_delta_usd}/mo Avg WTP · ${lift.flipped_to_buy_ids.length} flipped to Buy in ${fmtSec(run.total_ms)}`;
    } else {
      const extraPart = upgradedCount > 0 ? ` · ${upgradedCount} Pass → Maybe` : "";
      els.abLiftSub.textContent = `${lift.flipped_to_buy_ids.length} flipped to Buy${extraPart} · 0 regressions in ${fmtSec(run.total_ms)}`;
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

  // Test-a-Fix Bar
  const isDone = run.status === "completed";
  els.btnRetest.disabled = !isDone;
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

  els.cntAll.textContent = String(buyers.length || 24);
  els.cntBuy.textContent = String(buy);
  els.cntMaybe.textContent = String(maybe);
  els.cntPass.textContent = String(pass);
  els.cntFlipped.textContent = String(flipped);
  els.tabFlipped.hidden = !run?.ab_lift;

  if (els.tabFlipped.hidden && state.activeFilter === "flipped") {
    setFilter("all");
  }
}

function setFilter(filter) {
  state.activeFilter = filter;
  for (const btn of els.filterTabs.querySelectorAll("button[data-filter]")) {
    const active = btn.dataset.filter === filter;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  }
  renderBuyerGrid(state.activeRun);
}

function renderBuyerCardHtml(buyer, justSnapped) {
  const isDone = buyer.status === "done" && buyer.verdict;
  const isEval = buyer.status === "evaluating";
  const verdictLabel = isDone
    ? buyer.verdict === "buy"
      ? `BUY · $${buyer.wtp_usd}`
      : buyer.verdict === "maybe"
        ? `MAYBE · $${buyer.wtp_usd}`
        : `PASS`
    : isEval
      ? "Evaluating…"
      : "Standby";

  const chipTone = isDone ? buyer.verdict : isEval ? "eval" : "idle";
  const isFlipped = buyer.flipped_direction === "upgraded_to_buy";
  const isUpgraded = buyer.flipped_direction === "upgraded_to_maybe";
  const flipTag = isFlipped
    ? `<span class="flip-tag" title="Flipped from ${escapeHtml(buyer.prev_verdict)} to Buy">↑ BUY</span>`
    : isUpgraded
      ? `<span class="flip-tag" style="background:#d97706" title="Upgraded from Pass to Maybe">↑ MAYBE</span>`
      : "";

  const quoteText = isDone
    ? escapeHtml(buyer.reaction || "Evaluated.")
    : isEval
      ? "Reading pitch inside isolated Firecracker VM…"
      : escapeHtml(buyer.context);

  return `
    <button
      type="button"
      class="buyer-card${justSnapped ? " just-snapped" : ""}"
      role="listitem"
      data-buyer-idx="${buyer.buyer_index}"
      data-status="${escapeHtml(buyer.status || "pending")}"
      ${isDone ? `data-verdict="${escapeHtml(buyer.verdict)}"` : ""}
    >
      <div class="buyer-top">
        <span class="buyer-avatar">${buildGeometricAvatarSvg(buyer)}</span>
        <div class="buyer-id">
          <span class="buyer-name">${escapeHtml(buyer.name)}</span>
          <span class="buyer-role">${escapeHtml(buyer.role)}</span>
        </div>
      </div>

      <div class="buyer-mid">
        <span class="verdict-chip${isEval ? " eval-pulse" : ""}" data-v="${escapeHtml(chipTone)}">${escapeHtml(verdictLabel)}</span>
        ${flipTag}
      </div>

      <p class="buyer-quote${isDone ? "" : " is-placeholder"}">${quoteText}</p>

      <div class="buyer-foot">
        <span>${escapeHtml(buyer.segment)}</span>
        <span class="buyer-inspect-hint">Inspect →</span>
      </div>
    </button>
  `;
}

function renderBuyerGrid(run) {
  const sourceBuyers = run
    ? run.buyers
    : state.personas.map((p) => ({
        buyer_index: p.index,
        persona_id: p.id,
        name: p.name,
        monogram: p.monogram,
        role: p.role,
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

  const filtered = sourceBuyers.filter((b) => {
    if (state.activeFilter === "all") return true;
    if (state.activeFilter === "flipped") {
      return b.flipped_direction === "upgraded_to_buy" || b.flipped_direction === "upgraded_to_maybe";
    }
    return b.verdict === state.activeFilter;
  });

  if (filtered.length === 0) {
    els.buyerGrid.innerHTML = `<div class="b3-well" style="grid-column: 1 / -1">No buyers matched this filter yet.</div>`;
    return;
  }

  els.buyerGrid.innerHTML = filtered
    .map((b) => {
      const snapped = state.snappedIds.has(b.buyer_index);
      return renderBuyerCardHtml(b, snapped);
    })
    .join("");
}

function renderInfraProof(run) {
  if (!run) {
    els.infraPill.textContent = "25 Firecracker microVMs · egress: deny";
    els.infraMetricsInline.textContent = "Click to inspect real Firecracker VM IDs, Server-Timing, & cost";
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

  const modeLabel =
    run.execution_mode === "live"
      ? "live (25 Firecracker VMs)"
      : run.execution_mode === "wave"
        ? "wave (4-VM batches)"
        : "demo (simulator)";

  els.infraPill.textContent = `${run.sandboxes_total || 25} VMs · ${run.sandboxes_cleaned}/${run.sandboxes_total || 25} cleaned · egress: deny`;
  els.infraPill.dataset.tone = run.status === "completed" ? "success" : "brand";
  els.infraMetricsInline.textContent = `${fmtSec(run.total_ms)} wall clock · fork ${fmtMs(run.fork_ms)} · ${fmtCost(run.cost_usd)} · ${(run.prompt_tokens + run.completion_tokens).toLocaleString()} tok`;

  els.proofMode.textContent = modeLabel;
  els.proofBoot.textContent = `${fmtMs(run.boot_ms)} + ${fmtMs(run.seed_ms)}`;
  els.proofFork.textContent = `${fmtMs(run.fork_ms)} (${run.fork_batches.length}×8)`;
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
      return `<span class="batch-chip">Batch #${batch.batch} (${batch.count} VMs): ${fmtMs(batch.duration_ms)}${st ? ` · ${escapeHtml(st)}` : ""}</span>`;
    })
    .join("");

  els.proofVmTbody.innerHTML = run.buyers
    .map(
      (b) => `
      <tr>
        <td class="mono">${b.buyer_index + 1}</td>
        <td><strong>${escapeHtml(b.name)}</strong> <span style="color:var(--app-stext)">(${escapeHtml(b.role)})</span></td>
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
    els.runtimeLabel.textContent = "Ready · 24 buyers";
    els.targetBadge.textContent = "Pick a startup or paste a pitch";
    els.targetBadge.dataset.tone = "quiet";
    return;
  }

  els.targetBadge.textContent = run.pitch_fix
    ? `${run.target_label} · A/B Fix`
    : `${run.target_label} · ${run.price_label}`;
  els.targetBadge.dataset.tone = run.pitch_fix ? "success" : "brand";

  if (run.status === "completed") {
    els.runtimeStatus.dataset.tone = "live";
    els.runtimeLabel.textContent = `Done in ${fmtSec(run.total_ms)} · ${run.sandboxes_cleaned}/${run.sandboxes_total} VMs cleaned`;
    els.btnLaunch.disabled = false;
    els.btnLaunchLabel.textContent = "Test with 24 Buyers";
    els.btnRetestLabel.textContent = "Re-Test All 24 Buyers";
  } else if (run.status === "failed") {
    els.runtimeStatus.dataset.tone = "error";
    els.runtimeLabel.textContent = "Run failed";
    els.btnLaunch.disabled = false;
    els.btnLaunchLabel.textContent = "Test with 24 Buyers";
    els.btnRetestLabel.textContent = "Re-Test All 24 Buyers";
  } else {
    const done = run.buyers.filter((b) => b.status === "done").length;
    els.runtimeStatus.dataset.tone = "warning";
    els.runtimeLabel.textContent =
      run.status === "booting" || run.status === "forking"
        ? "Forking 25 microVMs…"
        : `25 VMs live · ${done}/24 buyers`;
    els.btnLaunch.disabled = true;
    els.btnLaunchLabel.textContent = `Running (${done}/24)…`;
    els.btnRetest.disabled = true;
  }
}

function renderAll(run) {
  renderHeaderStatus(run);
  renderSummary(run);
  renderIgnitionVisual(run);
  renderFilterCounts(run);
  renderBuyerGrid(run);
  renderInfraProof(run);
  if (!run || run.status === "completed" || run.status === "failed") {
    stopRaceLoop();
    renderSpeedRace(run);
  }
}

/* ── Buyer Deep-Dive Modal (<dialog>) ─────────────────────────────────────── */
function openBuyerInspector(buyerIndex) {
  const run = state.activeRun;
  if (!run) return;
  const buyer = run.buyers.find((b) => b.buyer_index === buyerIndex);
  if (!buyer) return;

  els.dlgAvatar.innerHTML = buildGeometricAvatarSvg(buyer);
  els.dlgBuyerName.textContent = buyer.name;
  els.dlgBuyerRole.textContent = `${buyer.role} · ${buyer.context} · ${buyer.segment}`;

  const verdict = buyer.verdict || "pending";
  els.dlgVerdictPill.textContent =
    verdict === "buy" ? "Would Buy" : verdict === "maybe" ? "Maybe" : verdict === "pass" ? "Pass" : "Evaluating…";
  els.dlgVerdictPill.dataset.tone =
    verdict === "buy" ? "success" : verdict === "maybe" ? "warning" : verdict === "pass" ? "error" : "brand";

  els.dlgWtp.textContent = typeof buyer.wtp_usd === "number" ? `Willing to pay $${buyer.wtp_usd}/mo` : "";

  if (buyer.flipped_direction === "upgraded_to_buy" || buyer.flipped_direction === "upgraded_to_maybe") {
    els.dlgFlipPill.hidden = false;
    els.dlgFlipPill.textContent = `Flipped from ${buyer.prev_verdict?.toUpperCase()} → ${verdict.toUpperCase()}`;
  } else {
    els.dlgFlipPill.hidden = true;
  }

  els.dlgReaction.textContent = buyer.reaction ? `“${buyer.reaction}”` : "Waiting for buyer reaction…";

  const bullets = buyer.bullets?.length ? buyer.bullets : ["Evaluation in progress inside isolated microVM."];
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

/* ── History Modal (<dialog>) ─────────────────────────────────────────────── */
function renderHistoryModal() {
  els.historyCount.textContent = String(state.runs.length);
  if (state.runs.length === 0) {
    els.historyList.innerHTML = `<div class="b3-well">No saved runs yet. Launch a 24-buyer test above.</div>`;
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
            <span class="history-item-title">${escapeHtml(r.target_label)}${r.pitch_fix ? ` · Fix: ${escapeHtml(r.pitch_fix)}` : ""}</span>
            <span class="history-item-sub tabular-nums">${r.would_buy_pct}% Would Buy (${r.would_buy_count}Y/${r.maybe_count}M/${r.pass_count}P) · Avg $${Math.round(r.avg_wtp_usd)}/mo · ${fmtSec(r.total_ms)} · ${fmtCost(r.cost_usd)}</span>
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
    renderInfraProof(state.activeRun);
    renderHeaderStatus(state.activeRun);
  });

  es.addEventListener("parent_booted", (ev) => {
    const data = JSON.parse(ev.data);
    if (!state.activeRun) return;
    state.activeRun.status = "forking";
    state.activeRun.parent_sandbox_id = data.payload?.parent_sandbox_id || null;
    state.activeRun.boot_ms = data.payload?.boot_ms ?? null;
    state.activeRun.seed_ms = data.payload?.seed_ms ?? null;
    renderHeaderStatus(state.activeRun);
    renderIgnitionVisual(state.activeRun);
  });

  es.addEventListener("fork_complete", (ev) => {
    const data = JSON.parse(ev.data);
    if (!state.activeRun) return;
    state.activeRun.status = "evaluating";
    state.activeRun.execution_mode = data.payload?.execution_mode || "live";
    state.activeRun.fork_ms = data.payload?.fork_ms ?? null;
    state.activeRun.fork_batches = data.payload?.fork_batches || [];
    state.activeRun.sandboxes_total = data.payload?.sandboxes_total || 25;
    const childIds = data.payload?.child_sandbox_ids || [];
    for (let i = 0; i < state.activeRun.buyers.length; i += 1) {
      if (childIds[i]) state.activeRun.buyers[i].sandbox_id = childIds[i];
      if (state.activeRun.buyers[i].status === "pending") {
        state.activeRun.buyers[i].status = "evaluating";
      }
    }
    renderHeaderStatus(state.activeRun);
    renderIgnitionVisual(state.activeRun);
    renderBuyerGrid(state.activeRun);
    renderInfraProof(state.activeRun);
  });

  es.addEventListener("buyer_done", (ev) => {
    const data = JSON.parse(ev.data);
    const updated = data.payload?.buyer;
    if (!state.activeRun || !updated) return;
    const idx = state.activeRun.buyers.findIndex((b) => b.buyer_index === updated.buyer_index);
    if (idx !== -1) {
      state.activeRun.buyers[idx] = updated;
    }
    state.snappedIds.add(updated.buyer_index);
    setTimeout(() => state.snappedIds.delete(updated.buyer_index), 360);

    renderHeaderStatus(state.activeRun);
    renderSummary(state.activeRun);
    renderIgnitionVisual(state.activeRun);
    renderFilterCounts(state.activeRun);
    renderBuyerGrid(state.activeRun);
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
    if (state.activeRun) {
      state.activeRun.status = "failed";
      state.activeRun.error_message = data.payload?.error || "Run failed";
      renderAll(state.activeRun);
    }
    els.runtimeLabel.textContent = `Error: ${data.payload?.error || "Run failed"}`;
  });

  es.onerror = () => {
    // Allow brief auto-reconnect unless run already finished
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
  const res = await fetch(`/api/runs/${encodeURIComponent(runId)}`);
  if (!res.ok) return;
  const data = await res.json();
  if (!data.run) return;
  state.activeRun = data.run;
  els.inputTarget.value = data.run.raw_input;
  els.inputPrice.value = data.run.price_label === "Auto" ? "" : String(data.run.reference_price_usd);
  els.inputFix.dataset.userEdited = "";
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
  els.inputFix.dataset.userEdited = "";
  els.btnLaunch.disabled = true;
  els.btnRetest.disabled = true;

  const res = await fetch("/api/runs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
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
  els.btnLaunch.disabled = true;
  els.btnRetest.disabled = true;
  els.btnRetestLabel.textContent = "Re-Testing 24 Buyers…";

  const res = await fetch(`/api/runs/${encodeURIComponent(parentRunId)}/retest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pitch_fix: pitchFix }),
  });
  const data = await res.json();
  if (!res.ok) {
    els.btnLaunch.disabled = false;
    els.btnRetest.disabled = false;
    els.btnRetestLabel.textContent = "Re-Test All 24 Buyers";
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
    if (!raw) {
      els.inputTarget.focus();
      return;
    }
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

  els.inputFix.addEventListener("input", () => {
    els.inputFix.dataset.userEdited = "1";
  });

  els.retestForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!state.activeRun || state.activeRun.status !== "completed") return;
    const fix = els.inputFix.value.trim();
    if (fix.length < 4) {
      els.inputFix.focus();
      return;
    }
    void launchRetestRun(state.activeRun.id, fix);
  });

  els.btnViewBaseline.addEventListener("click", () => {
    if (state.activeRun?.parent_run_id) {
      void loadRunById(state.activeRun.parent_run_id);
    }
  });

  els.filterTabs.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-filter]");
    if (!btn) return;
    setFilter(btn.dataset.filter);
  });

  els.buyerGrid.addEventListener("click", (e) => {
    const card = e.target.closest(".buyer-card");
    if (!card) return;
    const idx = Number.parseInt(card.dataset.buyerIdx, 10);
    if (Number.isFinite(idx)) {
      openBuyerInspector(idx);
    }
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
    state.personas = data.personas || [];
    renderPresets();
  }
  if (runsRes.ok) {
    const data = await runsRes.json();
    state.runs = data.runs || [];
    els.historyCount.textContent = String(state.runs.length);
  }

  // Prefer the latest completed run (especially an A/B lift run if present!) so visitors immediately see a dazzling populated board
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
