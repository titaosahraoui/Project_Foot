import { logger } from "./lib/logger";
import { closeLifecycleQueue } from "./lib/queue";
import { createLifecycleWorker, reconcileLifecycleDeadlines } from "./workers/lifecycle.worker";

// ---------------------------------------------------------------------------
// Worker Process Entrypoint with Graceful Shutdown (M13-T02 / M13-T03)
// ---------------------------------------------------------------------------

export async function startWorker() {
  logger.info("Starting FootConnect lifecycle worker process...");

  // Run startup reconciliation: scan due/incomplete deadlines via public services
  await reconcileLifecycleDeadlines();

  const worker = createLifecycleWorker();

  let isShuttingDown = false;

  async function shutdown(signal: string) {
    if (isShuttingDown) return;
    isShuttingDown = true;
    logger.info({ signal }, "Shutting down lifecycle worker gracefully...");

    try {
      await worker.close();
      await closeLifecycleQueue();
      logger.info("Lifecycle worker stopped cleanly.");
      process.exit(0);
    } catch (err: any) {
      logger.error({ error: err?.message }, "Error during lifecycle worker shutdown.");
      process.exit(1);
    }
  }

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  logger.info("Lifecycle worker is active and awaiting jobs.");
  return worker;
}

if (require.main === module) {
  startWorker().catch((err) => {
    logger.error({ error: err?.message }, "Fatal error starting lifecycle worker process");
    process.exit(1);
  });
}
