import { execSync } from "node:child_process";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { LOCAL_WORLD_ENV } from "../src/dev/local-world";

/**
 * A private world for trying the Player app on a phone: PostgreSQL and Redis in Docker, and the API
 * with the lifecycle worker in this process. It never uses the database or Redis in `.env`, and
 * shares nothing with the integration tests.
 *
 *   pnpm local-world           # start it; the first start seeds it, later ones keep its data
 *   pnpm local-world --fresh   # delete its data and seed again
 */
const apiDir = resolve(__dirname, "..");

function run(command: string): void {
  execSync(command, { cwd: apiDir, stdio: "inherit" });
}

function isPortFree(port: number): Promise<boolean> {
  return new Promise((done) => {
    const server = createServer();
    server.once("error", () => done(false));
    server.listen(port, () => server.close(() => done(true)));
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

  console.info(
    "\nLocal world ready. In a second terminal: pnpm --filter @footconnect/mobile dev" +
      "\nScan the code with the phone on the same Wi-Fi. Accounts: docs/seed-accounts.md\n",
  );
  await import("../src/main");
}

main().catch((error: unknown) => {
  console.error(`Local world failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
