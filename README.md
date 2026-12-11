# Buyer Swarm (`b3-buyer-swarm`)

24 live AI customers in 25 isolated Firecracker microVMs stress-test any startup URL or 1-sentence pitch in ~3 seconds on B3IQ. Paste a domain like `linear.app` or a product pitch with a price, watch 24 diverse buyers react simultaneously via live SSE, tweak the pitch to fix the #1 dealbreaker, and measure live A/B conversion lift in one click — zero external API keys, one `b3iq.yaml`.

**Live demo:** [https://buyer-swarm.b3iq.app](https://buyer-swarm.b3iq.app)

<a href="https://b3iq.org/deploy?repo=https://github.com/b3-fun/b3-buyer-swarm">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/deploy-on-b3iq-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="./assets/deploy-on-b3iq-light.svg">
    <img alt="Deploy on B3IQ" src="./assets/deploy-on-b3iq-dark.svg" height="38">
  </picture>
</a>

<br/>

![Buyer Swarm on B3IQ — 24 live AI customers in isolated Firecracker microVMs with Would-Buy gauge, Live Speed Race, and A/B pitch fix lift](./assets/preview.png)

### Live Demo

![Buyer Swarm live A/B pitch re-test — 25 Firecracker microVMs spawning and flipping buyers in under 3 seconds](./assets/demo.gif)

---

## How it works

1. **Live site scrape + parallel boot:** For any startup URL (`linear.app`, `stripe.com`, `figma.com`, or any domain), B3IQ Vision (`POST /v1/vision/scrape`, `only_main_content: true`) pulls live positioning while 1 seed Firecracker microVM (`512 MiB`, `1 vCPU`, `egress: deny`) boots in parallel (~20 ms) and loads the buyer ROI script.
2. **1 → 24 COW fork ignition:** Three parallel `POST /v1/sandboxes/{id}/fork` calls (`3 × 8 = 24` child microVMs, 25 total) clone the warm parent VM in ~0.8–1.9 s while a fast distillation pass turns raw homepage copy into a clean product brief.
3. **24 simultaneous buyers:** Each buyer executes its isolated price-elasticity & ROI model inside its own `egress: deny` Firecracker VM (~25–55 ms) in parallel with `b3os/default` evaluation gated by a 16-wide concurrency semaphore (`max_tokens: 140`, `temperature: 0.55`, compact JSON). Cards snap live via SSE into **Would Buy**, **Maybe**, or **Pass**.
4. **One-click A/B pitch re-test:** Edit the pre-filled **Test a Fix** bar directly under the verdict strip and run a second 24-buyer wave (~2.7–3.2 s) to measure exact conversion lift, willingness-to-pay shift, and individual buyers who flipped. Every run cleans up all 25/25 microVMs inside `finally`.

---

## B3IQ vs. Legacy Cloud Stack

Measured live on `https://buyer-swarm.b3iq.app` (25 Firecracker microVMs, 24 `b3os/default` buyer evaluations, 1 synthesis pass, `25/25` cleaned):

| Dimension | B3IQ All-in-One (`1 b3iq.yaml`) | Legacy Cloud Stack (`AWS/Railway + E2B + OpenAI + Firecrawl`) |
| :--- | :--- | :--- |
| **24-buyer wall clock** | **2.7 s – 3.5 s** | ~95 s est (~30× slower) |
| **Cost per 24-buyer run** | **~$0.003** | ~$0.42 est (~130× higher) |
| **MicroVM provisioning** | **1 parent + 3×8 COW fork (~0.8–1.9 s)** | Sequential cold container boots |
| **Network isolation** | **`egress: deny` default on all 25 VMs** | Separate per-vendor firewall config |
| **Vendors / API keys** | **1 platform · 0 external keys** | 4 vendors · 4 API keys |

---

## Quickstart

```bash
# Deploy directly on B3IQ (zero external API keys)
npx b3iq deploy https://github.com/b3-fun/b3-buyer-swarm

# Local verification (Node >= 22.18)
npm install
npx tsc --noEmit
npm test

# Offline local preview (simulated 25-VM fork + buyer verdicts)
DEMO_MODE=1 npm start   # http://localhost:8000
```

## API & Evals

- `GET /healthz`: readiness probe, SQLite status, active microVM count, and inference concurrency cap.
- `GET /api/presets`: example startup URLs, 1-sentence pitch presets, and the 24 buyer persona definitions.
- `POST /api/runs`: launch a 24-buyer swarm (`input`, optional `price_usd`, `preset_id`).
- `POST /api/runs/:id/retest`: run a live A/B pitch fix wave (`pitch_fix`) against a completed baseline and compute conversion lift.
- `GET /api/runs/:id/events`: live SSE stream (`snapshot`, `scrape_done`, `parent_booted`, `fork_complete`, `buyer_done`, `synthesis_done`, `cleanup_done`, `run_complete`).
- `GET /api/runs`, `GET /api/runs/:id`, `DELETE /api/runs/:id`: persisted SQLite run history.
- `POST /api/eval`: CI eval endpoint wired to `evals/cases.jsonl` in `b3iq.yaml`.

Apache-2.0 · Built on [B3IQ](https://b3iq.org)
