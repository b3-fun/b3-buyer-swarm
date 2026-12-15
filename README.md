<p align="center">
  <img src="./assets/hero-banner.png" alt="Buyer Swarm on B3IQ" width="880" />
</p>

<p align="center">
  <a href="https://b3iq.org/deploy?repo=https://github.com/b3-fun/b3-buyer-swarm">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./assets/deploy-on-b3iq-dark.svg">
      <source media="(prefers-color-scheme: light)" srcset="./assets/deploy-on-b3iq-light.svg">
      <img alt="Deploy on B3IQ" src="./assets/deploy-on-b3iq-dark.svg" height="38">
    </picture>
  </a>&nbsp;&nbsp;
  <a href="https://buyer-swarm.b3iq.app">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./assets/try-live-demo-dark.svg">
      <source media="(prefers-color-scheme: light)" srcset="./assets/try-live-demo-light.svg">
      <img alt="Try Live Demo" src="./assets/try-live-demo-dark.svg" height="38">
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://buyer-swarm.b3iq.app"><b>Live App</b></a> &middot;
  <a href="#live-walkthrough">Demo</a> &middot;
  <a href="#architecture">Architecture</a> &middot;
  <a href="#b3iq-vs-diy-stack">B3IQ vs. DIY</a> &middot;
  <a href="#quickstart">Quickstart</a> &middot;
  <a href="https://b3iq.org/platform/templates">All Templates</a>
</p>

100 live AI customers (`200 Mega` mode runs 201 VMs) across 10 market segments stress-test any startup URL or one-line pitch in ~11 seconds for under a cent. Watch the 10×10 stadium erupt live over SSE, edit the pitch to address the top objection, and measure real A/B conversion lift in one click.

<p align="center">
  <img src="./assets/preview.png" alt="Buyer Swarm on B3IQ — 100 live AI buyers across 10 market segments in 101 Firecracker microVMs" width="880" />
</p>

## Live Walkthrough

<p align="center">
  <img src="./assets/demo.gif" alt="Buyer Swarm animated walkthrough on buyer-swarm.b3iq.app" width="880" />
</p>

<p align="center"><em>101 Firecracker microVMs streaming live buyer verdicts and A/B pitch fix lift on buyer-swarm.b3iq.app.</em></p>

## Architecture

<p align="center">
  <img src="./assets/architecture.png" alt="Buyer Swarm B3IQ architecture" width="880" />
</p>

<p align="center"><em>Pipelined Firecracker COW waves keep at most 21 VMs active while evaluating 100–200 buyers. On an account that may run fewer at once (new ones get 10), the waves shrink to fit, and a run takes longer.</em></p>

## B3IQ vs. DIY Stack

<p align="center">
  <img src="./assets/stack-comparison.png" alt="B3IQ vs. DIY Stack — Buyer Swarm" width="880" />
</p>

<p align="center"><em>Live measured timings on <a href="https://buyer-swarm.b3iq.app"><code>buyer-swarm.b3iq.app</code></a> vs estimated stitched cloud baselines. Full benchmark suite and raw JSON in <a href="https://github.com/b3-fun/b3-platform-benchmarks">b3-fun/b3-platform-benchmarks</a>.</em></p>

<details>
<summary><strong>View measured swarm vs. legacy cloud breakdown</strong></summary>

<br/>

| Scale / Workload | B3IQ Unified (`1 b3iq.yaml`) | Legacy Cloud Est. (4 vendors · 4 keys) | Advantage |
| :--- | :--- | :--- | :--- |
| **100 Buyers (`101` VMs, default)** | **`~11.3 s` · `$0.0066`** (`0` errors) | ~6.5 min · ~$1.80 | **~34× faster · ~250× cheaper** |
| **200 Buyers Mega (`201` VMs)** | **`~22 s` · `$0.0111`** (`201/201` cleaned) | ~13.0 min · ~$3.60 | **~35× faster · ~330× cheaper** |
| **Live A/B Pitch Fix (`linear.app`)** | **`53% -> 75–84%` Would Buy** (`+22–31 pts`) | Separate eval stack | 1-click live lift |

</details>

## Quickstart

```bash
# Deploy directly from GitHub on B3IQ (zero secrets required)
npx b3iq deploy https://github.com/b3-fun/b3-buyer-swarm

# Local tests & offline demo
npm install && npx tsc --noEmit && npm test
DEMO_MODE=1 npm start   # http://localhost:8000
```

<details>
<summary><strong>10 market segments, A/B re-test & API</strong></summary>

<br/>

- **10 segments:** Enterprise Execs, Finance & CFOs, Engineering, Security & IT, Startup Founders, Product & Design, Agencies, SMB Owners, Creators & Solo, Everyday Consumers.
- **Live A/B lift:** Edit the pre-filled pitch fix bar and re-run all 50, 100, or 200 buyers (`POST /api/runs/:id/retest`) — lifted `linear.app` from `53% -> 75–84%` Would Buy live.
- **Endpoints:** `GET /healthz`, `GET /api/presets`, `POST /api/runs`, `POST /api/runs/:id/retest`, `GET /api/runs/:id/events` (SSE), `GET/DELETE /api/runs/:id`, `POST /api/eval`.
- **Cleanup & CI evals:** Every child VM is destroyed inside `finally` (`101/101` & `201/201` cleaned); `b3iq.yaml` runs `evals/cases.jsonl`.

</details>

### Check live inference

`/healthz` checks service readiness. To check a new run, use its saved result. This command exits nonzero for a simulation, missing votes, a local summary or a failed page lookup.

```sh
curl -fsS "$BASE_URL/api/runs/$RUN_ID" | jq -e '
  .run | .status == "completed" and .demo_mode == false and .inference.verified == true'
```

Inspect `inference.models`, `verdicts`, `missing`, `brief` and `summary` for details. Buyers without a valid vote, price and reaction have status `error` and no vote. Percentages use only valid responses. Zero responses fail the run. Comparisons require two complete groups of the same size and mode. Older replays have no inference record.

If an older node returns HTTP 404 with code `model_not_available` for `b3iq/default`, the client tries `b3os/default` once within the original timeout. No other error or model triggers this alias change. To verify direct support, also require `.inference.alias_fallbacks == 0`. This count tracks successful compatibility responses.

CLI 0.3.4 checks the model grant against the node’s advertised ID. Keep `b3os/default` in `infer.models` and `uses` when deploying with that version. `B3IQ_MODEL` selects the name the app requests.

---

Apache-2.0 · Built on [B3IQ](https://b3iq.org) · [Browse all templates](https://b3iq.org/platform/templates)
