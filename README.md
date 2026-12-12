# Buyer Swarm (`b3-buyer-swarm`)

100 live AI customers (or 200 in Mega mode) in 101–201 isolated Firecracker microVMs stress-test any startup URL or 1-sentence pitch in ~11 seconds for under 1 cent on B3IQ. Paste a domain like `linear.app` or a product pitch with a price, watch a 10×10 stadium of buyers across 10 real market segments erupt live via SSE, edit the pitch to fix the #1 dealbreaker, and measure live A/B conversion lift in one click — zero external API keys, one `b3iq.yaml`.

**Live demo:** [https://buyer-swarm.b3iq.app](https://buyer-swarm.b3iq.app)

<a href="https://b3iq.org/deploy?repo=https://github.com/b3-fun/b3-buyer-swarm">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/deploy-on-b3iq-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="./assets/deploy-on-b3iq-light.svg">
    <img alt="Deploy on B3IQ" src="./assets/deploy-on-b3iq-dark.svg" height="38">
  </picture>
</a>

<br/>

![Buyer Swarm on B3IQ — 100 live AI customers across 10 market segments in 101 Firecracker microVMs with 10-Segment PMF bars, Live Speed Race, and A/B pitch fix lift](./assets/preview.png)

### Live Demo

![Buyer Swarm live 100-buyer A/B pitch re-test — 101 Firecracker microVMs erupting across the 10×10 stadium and flipping buyers live](./assets/demo.gif)

---

## How it works

1. **Live site scrape + parallel seed boot:** For any startup URL (`linear.app`, `stripe.com`, `figma.com`, or any domain), B3IQ Vision (`POST /v1/vision/scrape`, `only_main_content: true`) extracts live positioning while 1 forkable Firecracker microVM (`512 MiB`, `1 vCPU`, `egress: deny`) boots in ~15 ms and loads the isolated ROI/price-elasticity script.
2. **Pipelined 10-VM COW waves (50 / 100 / 200 Mega):** A 20-slot per-VM semaphore pipelines waves of `POST /v1/sandboxes/{id}/fork` (`count: 10`), spawning **101 real microVMs** for 100 buyers (or **201 microVMs** in 200 Mega mode) while strictly capping peak active VMs at ≤21 and destroying every child VM immediately in `finally`.
3. **16-wide `b3os/default` streaming + 10-Segment PMF:** All 100 (or 200) buyer evaluations stream concurrently through a 16-wide semaphore (`max_tokens: 96`, `temperature: 0.55`, compact JSON) across 10 market segments (`Enterprise Execs`, `Finance & CFOs`, `Engineering`, `Security & IT`, `Startup Founders`, `Product & Design`, `Agencies`, `SMB Owners`, `Creators & Solo`, `Everyday Consumers`). Tiles light up live across the 10×10 stadium alongside real human quotes and a live 10-segment PMF bar chart.
4. **One-click A/B pitch re-test:** Edit the pre-filled **Test a Fix** bar beneath the verdict strip and re-run all 50, 100, or 200 buyers to watch entire enterprise, finance, and agency rows flip from Pass/Maybe to Buy in real time.

---

## B3IQ vs. Legacy Cloud Stack

Measured live on `https://buyer-swarm.b3iq.app` (`mode: "live"`, zero 429s, zero buyer errors, `101/101` and `201/201` microVMs cleaned):

| Scale / Dimension | B3IQ Unified (`1 b3iq.yaml`) | Legacy Cloud Stack (`AWS + E2B + OpenAI + Firecrawl`) |
| :--- | :--- | :--- |
| **100 Buyers (101 VMs, default)** | **~11 s · $0.007 (<1¢)** | ~6.5 min est (~34× slower) · ~$1.80 (~250× higher) |
| **200 Buyers Mega (201 VMs)** | **~22 s · $0.011 (~1¢)** | ~13.0 min est (~35× slower) · ~$3.60 (~330× higher) |
| **Live A/B Fix Lift (`linear.app`)** | **53% → 84% Would Buy (+31 pts, 31 flipped)** | Separate eval + orchestration stack |
| **MicroVM Concurrency & Cleanup** | **10×10 COW waves · peak ≤21 active · 101/101 cleaned** | Sequential cold container boots |
| **Network Isolation & Keys** | **`egress: deny` default · 1 platform · 0 external keys** | 4 vendors · 4 API keys |

---

## Quickstart

```bash
# Deploy directly on B3IQ (zero external API keys)
npx b3iq deploy https://github.com/b3-fun/b3-buyer-swarm

# Local verification (Node >= 22.18)
npm install
npx tsc --noEmit
npm test

# Offline local preview (simulated 50/100/200-VM waves + buyer verdicts)
DEMO_MODE=1 npm start   # http://localhost:8000
```

## API & Evals

- `GET /healthz`: readiness probe, SQLite status, active microVM count, supported scales (`50`, `100`, `200`), and inference cap.
- `GET /api/presets`: startup URLs, pitch presets, 10 segments, 100 default personas, and scaled legacy baselines.
- `POST /api/runs`: launch a 50, 100, or 200-buyer swarm (`input`, `buyer_count`, optional `price_usd`, `preset_id`).
- `POST /api/runs/:id/retest`: run a live A/B pitch fix wave (`pitch_fix`) against a completed run and compute conversion lift.
- `GET /api/runs/:id/events`: live SSE stream (`snapshot`, `scrape_done`, `parent_booted`, `wave_forked`, `buyer_done`, `fork_complete`, `synthesis_done`, `cleanup_done`, `run_complete`).
- `GET /api/runs`, `GET /api/runs/:id`, `DELETE /api/runs/:id`: persisted SQLite run history.
- `POST /api/eval`: CI eval endpoint wired to `evals/cases.jsonl` in `b3iq.yaml`.

Apache-2.0 · Built on [B3IQ](https://b3iq.org)
