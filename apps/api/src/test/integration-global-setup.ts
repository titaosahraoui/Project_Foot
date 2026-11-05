import { execSync } from "node:child_process";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";

/** Test files run in this many parallel workers, each against its own cloned database. */
export const INTEGRATION_WORKERS = Math.max(1, Math.min(availableParallelism() - 1, 8));

const SERVER_URL = "postgresql://test:test@localhost:54329";
const TEMPLATE_DB = "footconnect_test";
export const workerDatabaseUrl = (poolId: string | number) =>
  `${SERVER_URL}/${TEMPLATE_DB}_${poolId}`;

const apiDir = resolve(__dirname, "../..");

/**
 * Runs once per `test:integration` run: start the RAM-backed containers, apply migrations to a
 * template database, then clone it once per worker. Cloning a template takes milliseconds, so
 * every run starts from an empty, fully-migrated schema without re-running migrations per file.
 */
export default async function setup(): Promise<void> {
  execSync("docker compose -f docker-compose.test.yml up -d --wait", {
    cwd: apiDir,
    stdio: "inherit",
  });

  const admin = new PrismaClient({ datasources: { db: { url: `${SERVER_URL}/postgres` } } });
  try {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${TEMPLATE_DB} WITH (FORCE)`);
    await admin.$executeRawUnsafe(`CREATE DATABASE ${TEMPLATE_DB}`);

    const templateUrl = `${SERVER_URL}/${TEMPLATE_DB}`;
    execSync("npx prisma migrate deploy", {
      cwd: apiDir,
      env: { ...process.env, DATABASE_URL: templateUrl, DIRECT_URL: templateUrl },
      stdio: "inherit",
    });

    for (let poolId = 1; poolId <= INTEGRATION_WORKERS; poolId++) {
      const name = `${TEMPLATE_DB}_${poolId}`;
      await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await admin.$executeRawUnsafe(`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE_DB}`);
    }
  } finally {
    await admin.$disconnect();
  }
}
