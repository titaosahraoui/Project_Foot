import { createApp } from "./app";
import { env } from "./config/env";
import { logger } from "./lib/logger";
import { prisma } from "./lib/prisma";
import { redis } from "./lib/redis";
import { startWorker } from "./worker";

async function main(): Promise<void> {
  const app = createApp();

  const server = app.listen(env.API_PORT, () => {
    logger.info(
      `FootConnect API listening on http://localhost:${env.API_PORT}`,
    );
  });

  // On hosts without background workers (Render free), the lifecycle worker runs in this
  // process. It rebuilds its jobs from PostgreSQL on start, so restarts lose nothing.
  const worker = env.RUN_WORKER_IN_PROCESS ? await startWorker({ embedded: true }) : null;

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Received ${signal}, shutting down...`);
    server.close();
    await worker?.stop().catch((err: unknown) => logger.error({ err }, "Worker shutdown failed"));
    await prisma.$disconnect().catch(() => undefined);
    redis.disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err: unknown) => {
  logger.error({ err }, "Fatal error starting the API");
  process.exit(1);
});
