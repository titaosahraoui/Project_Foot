import { config } from "dotenv";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

config({ path: resolve(__dirname, "../../../.env") });

/**
 * Reset-and-seed command (spec #103). Empties the database and the lifecycle queue, then
 * rebuilds the development world. Without --confirm it only reports what it would wipe.
 * It refuses, with or without --confirm, unless the database and Redis are on this computer.
 *
 *   pnpm --filter @footconnect/api prisma:seed            # dry run: target and row counts
 *   pnpm --filter @footconnect/api prisma:seed --confirm  # wipe and rebuild
 */
const QUEUE_TIMEOUT_MS = 20_000;

async function main() {
  const { values } = parseArgs({ options: { confirm: { type: "boolean", default: false } } });

  // Loaded after dotenv so the Prisma client and the queue see the connection settings.
  const { env } = await import("../src/config/env");
  const { assertLocalServices } = await import("../src/dev/local-only");
  assertLocalServices(env);
  const { prisma } = await import("../src/lib/prisma");
  const { assertSeedAllowed, clearLifecycleQueue, resetAndSeed } = await import("../src/dev/seed");
  const { SEED_PASSWORD } = await import("../src/dev/seed-world");

  try {
    assertSeedAllowed(env.NODE_ENV);

    const target = new URL(env.DATABASE_URL);
    const [users, teams, pitches, bookings, matches] = await Promise.all([
      prisma.user.count(),
      prisma.team.count(),
      prisma.pitch.count(),
      prisma.booking.count(),
      prisma.match.count(),
    ]);
    console.info(`Target database: ${target.hostname}${target.pathname} (NODE_ENV=${env.NODE_ENV})`);
    console.info("Rows that will be deleted, along with every other table:");
    console.table({ users, teams, pitches, bookings, matches });

    if (!values.confirm) {
      console.error("Nothing was changed. Re-run with --confirm to wipe this database and seed it.");
      process.exitCode = 1;
      return;
    }

    // Queue first: if Redis is unreachable, stop before touching the database.
    const { Queue } = await import("bullmq");
    const { LIFECYCLE_QUEUE_NAME, parseRedisConnection } = await import("../src/lib/queue");
    const queue = new Queue(LIFECYCLE_QUEUE_NAME, { connection: parseRedisConnection() });
    queue.on("error", () => undefined); // surfaced through the timeout below
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        queue.waitUntilReady().then(() => clearLifecycleQueue(queue)),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error("Could not reach Redis to clear the lifecycle queue.")),
            QUEUE_TIMEOUT_MS,
          );
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
      await queue.disconnect();
    }
    console.info("Lifecycle queue cleared.");

    const summary = await resetAndSeed(prisma, { nodeEnv: env.NODE_ENV });
    console.info("Database reset and seeded:");
    console.table(summary);
    console.info(`Every account uses the password "${SEED_PASSWORD}". Accounts: docs/seed-accounts.md`);
    console.info("Restart the lifecycle worker so it schedules the seeded deadlines.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(`Seed failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
