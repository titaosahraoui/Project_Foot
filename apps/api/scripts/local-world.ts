import { execSync, spawn } from "node:child_process";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { LOCAL_WORLD_ENV } from "../src/dev/local-world";

/**
 * A private world for trying the Player app on a phone: PostgreSQL and Redis in Docker, the API with
 * the lifecycle worker in this process, and Expo, which shows the QR code to scan. It never uses the database or Redis in `.env`, and
 * shares nothing with the integration tests.
 *
 *   pnpm local-world           # start it; the first start seeds it, later ones keep its data
 *   pnpm local-world --fresh   # delete its data and seed again
 */
const apiDir = resolve(__dirname, "..");
const repoDir = resolve(apiDir, "../..");
const mobileDir = resolve(apiDir, "../mobile");
const API_START_TIMEOUT_MS = 60_000;

function run(command: string, cwd = apiDir): void {
  execSync(command, { cwd, stdio: "inherit" });
}

function isPortFree(port: number): Promise<boolean> {
  return new Promise((done) => {
    const server = createServer();
    server.once("error", () => done(false));
    server.listen(port, () => server.close(() => done(true)));
  });
}

async function waitForApi(): Promise<void> {
  const deadline = Date.now() + API_START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const response = await fetch(`http://127.0.0.1:${LOCAL_WORLD_ENV.API_PORT}/health`).catch(() => null);
    if (response?.ok) return;
    await new Promise((wait) => setTimeout(wait, 250));
  }
  throw new Error(`The API did not start within ${API_START_TIMEOUT_MS / 1000} seconds.`);
}

/** Expo owns the terminal: it draws the QR code and reads the keys. Closing it stops the world. */
function startExpo(): void {
  const expoCli = require.resolve("expo/bin/cli", { paths: [mobileDir] });
  const expo = spawn(process.execPath, [expoCli, "start", "--go"], { cwd: mobileDir, stdio: "inherit" });
  process.on("exit", () => expo.kill());
  // The API's own handler for SIGINT closes the worker and the connections, then exits.
  expo.on("exit", () => process.emit("SIGINT"));
  expo.on("error", (error) => {
    console.error(`Expo could not start: ${error.message}`);
    process.emit("SIGINT");
  });
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { fresh: { type: "boolean", default: false } } });

  // Before anything reads `.env`. Child processes inherit these too.
  Object.assign(process.env, LOCAL_WORLD_ENV);

  // Checked first, so --fresh never deletes the data under an API that is using it.
  if (!(await isPortFree(Number(LOCAL_WORLD_ENV.API_PORT)))) {
    throw new Error(
      `Port ${LOCAL_WORLD_ENV.API_PORT} is in use, probably by \`pnpm dev\` or another local world. ` +
        "Stop it first: the phone would talk to that API, not this one.",
    );
  }

  // The API and the app read the shared packages from their build output, as `pnpm dev` does.
  run('pnpm exec turbo run build --filter "./packages/*" --ui stream --output-logs errors-only', repoDir);

  // -p: a COMPOSE_PROJECT_NAME in the shell would otherwise replace the file's project name.
  const compose = "docker compose -p footconnect-local -f docker-compose.local.yml";
  if (values.fresh) run(`${compose} down --volumes`);
  run(`${compose} up -d --wait`);
  run("npx prisma migrate deploy");

  const { prisma } = await import("../src/lib/prisma");
  if ((await prisma.user.count()) === 0) {
    run("npx tsx prisma/seed.ts --confirm");
  } else {
    console.info("Keeping this world's data. To seed it again: pnpm local-world --fresh");
  }

  // A line for every request would push the QR code off the screen. Warnings and errors still show.
  const { logger } = await import("../src/lib/logger");
  logger.level = "warn";
  await import("../src/main");
  await waitForApi();

  console.info(
    "\nLocal world ready. Scan the QR code with the phone on the same Wi-Fi (press c to show it again)." +
      "\nAccounts: docs/seed-accounts.md. Ctrl+C stops everything.\n",
  );
  startExpo();
}

main().catch((error: unknown) => {
  console.error(`Local world failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
