import { eraseOldCustomerDetails } from "./modules/bookings/bookings.service";
import { revokeDueAppleTokens } from "./modules/auth/external-sign-in/external-sign-in.service";
import * as notificationsService from "./modules/notifications/notifications.service";
import { deliverPushes } from "./modules/notifications/push/push.service";
import { logger } from "./lib/logger";
import { recordWorkerHeartbeat } from "./lib/observability";
import { closeLifecycleQueue } from "./lib/queue";
import { createLifecycleWorker, reconcileLifecycleDeadlines } from "./workers/lifecycle.worker";

// ---------------------------------------------------------------------------
// Worker Process Entrypoint with Graceful Shutdown (M13-T02 / M13-T03 / M14-T04)
// ---------------------------------------------------------------------------

export type StartWorkerOptions = {
  /**
   * Running inside the API process (RUN_WORKER_IN_PROCESS): the API owns the signal handlers
   * and the process exit, and calls `stop()` on shutdown.
   */
  embedded?: boolean;
};

export async function startWorker({ embedded = false }: StartWorkerOptions = {}) {
  logger.info("Starting FootConnect lifecycle worker process...");

  // Run startup reconciliation: scan due/incomplete deadlines via public services
  await reconcileLifecycleDeadlines();

  const worker = createLifecycleWorker();

  // Heartbeat loop: periodically refresh worker heartbeat in Redis (every 20s, TTL is 60s)
  await recordWorkerHeartbeat("lifecycle-worker");
  const heartbeatInterval = setInterval(async () => {
    try {
      await recordWorkerHeartbeat("lifecycle-worker");
    } catch (err: any) {
      logger.warn({ error: err?.message }, "Failed to refresh lifecycle worker heartbeat");
    }
  }, 20_000);
  heartbeatInterval.unref();

  let processingOutbox = false;
  const outboxInterval = setInterval(async () => {
    if (processingOutbox) return;
    processingOutbox = true;
    try {
      const result = await notificationsService.processOutbox();
      if (result.failedCount) logger.warn({ failedCount: result.failedCount }, "Outbox processing failed for some records");
    } catch (err: any) {
      logger.error({ error: err?.message }, "Failed to process notification outbox");
    } finally {
      processingOutbox = false;
    }
  }, 20_000);
  outboxInterval.unref();

  // On its own, so a slow answer from Expo never holds up the Inbox. Does nothing where push is off.
  let deliveringPushes = false;
  const pushInterval = setInterval(async () => {
    if (deliveringPushes) return;
    deliveringPushes = true;
    try {
      await deliverPushes();
    } catch (err: any) {
      logger.error({ error: err?.message }, "Failed to deliver pushes");
    } finally {
      deliveringPushes = false;
    }
  }, 5_000);
  pushInterval.unref();

  let revokingTokens = false;
  const revocationInterval = setInterval(async () => {
    if (revokingTokens) return;
    revokingTokens = true;
    try {
      await revokeDueAppleTokens();
    } catch (err: any) {
      logger.error({ error: err?.message }, "Failed to revoke Apple tokens");
    } finally {
      revokingTokens = false;
    }
  }, 60_000);
  revocationInterval.unref();

  // At the start too: a free host restarts more often than once a day.
  const eraseOldDetails = async () => {
    try {
      await eraseOldCustomerDetails();
    } catch (err: any) {
      logger.error({ error: err?.message }, "Failed to erase old customer details");
    }
  };
  await eraseOldDetails();
  const erasureInterval = setInterval(eraseOldDetails, 24 * 60 * 60 * 1000);
  erasureInterval.unref();

  let stopping: Promise<void> | null = null;

  /** Stops polling and closes the worker and queue. Safe to call more than once. */
  function stop(): Promise<void> {
    stopping ??= (async () => {
      clearInterval(heartbeatInterval);
      clearInterval(outboxInterval);
      clearInterval(pushInterval);
      clearInterval(revocationInterval);
      clearInterval(erasureInterval);
      await worker.close();
      await closeLifecycleQueue();
      logger.info("Lifecycle worker stopped cleanly.");
    })();
    return stopping;
  }

  if (!embedded) {
    const shutdown = async (signal: string) => {
      logger.info({ signal }, "Shutting down lifecycle worker gracefully...");
      try {
        await stop();
        process.exit(0);
      } catch (err: any) {
        logger.error({ error: err?.message }, "Error during lifecycle worker shutdown.");
        process.exit(1);
      }
    };
    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  }

  logger.info({ embedded }, "Lifecycle worker is active and awaiting jobs.");
  return { worker, stop };
}

if (require.main === module) {
  startWorker().catch((err) => {
    logger.error({ error: err?.message }, "Fatal error starting lifecycle worker process");
    process.exit(1);
  });
}
