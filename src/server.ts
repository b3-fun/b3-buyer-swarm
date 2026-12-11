import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { HttpB3IQClient } from "./b3iq.ts";
import { loadConfig } from "./config.ts";
import { BuyerSwarmDB } from "./db.ts";
import { DemoB3IQClient } from "./demo.ts";
import { BuyerSwarmEngine } from "./swarm.ts";

const config = loadConfig();
const db = new BuyerSwarmDB(config.dbPath);

const recovered = db.markInterruptedRuns();
if (recovered > 0) {
  console.log(`[b3-buyer-swarm] Marked ${recovered} interrupted run(s) from prior startup as failed`);
}

const b3iqClient = config.demoMode ? new DemoB3IQClient() : new HttpB3IQClient(config);
const engine = new BuyerSwarmEngine(config, db, b3iqClient);
const app = createApp({ config, db, engine });

const server = serve(
  {
    fetch: app.fetch,
    hostname: config.host,
    port: config.port,
  },
  (info) => {
    const modeLabel = config.demoMode ? "DEMO_MODE (offline simulator)" : `B3IQ (${config.b3iqApiUrl})`;
    console.log(
      `[b3-buyer-swarm] Buyer Swarm listening on http://${info.address}:${info.port} · ${modeLabel} · model=${config.model} · infer_cap=${config.inferConcurrency} · db=${config.dbPath}`,
    );
  },
);

let shuttingDown = false;
async function gracefulShutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[b3-buyer-swarm] Received ${signal}, draining active buyer runs and tearing down microVMs...`);

  const forceExitTimer = setTimeout(() => {
    console.error("[b3-buyer-swarm] Drain timeout exceeded, forcing exit");
    process.exit(1);
  }, 25_000);
  forceExitTimer.unref();

  try {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    await engine.shutdown();
    db.close();
    console.log("[b3-buyer-swarm] Clean shutdown complete");
    process.exit(0);
  } catch (err) {
    console.error("[b3-buyer-swarm] Shutdown error:", err);
    process.exit(1);
  }
}

process.on("SIGTERM", () => {
  void gracefulShutdown("SIGTERM");
});
process.on("SIGINT", () => {
  void gracefulShutdown("SIGINT");
});
