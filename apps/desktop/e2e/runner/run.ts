/**
 * `pnpm --filter @footconnect/desktop test:e2e` (#137). Brings up a throwaway world, runs the
 * Playwright suite against the real desktop app over WebView2's debug port, then tears it all down,
 * even when a step or a test fails:
 *
 *   1. the integration-test Docker services (`apps/api/docker-compose.test.yml`)
 *   2. a fresh database, migrated and seeded with the unified seed (`docs/seed-accounts.md`)
 *   3. a debug build of the app with the test API baked in, in its own Cargo target folder
 *   4. the API on a test port, so the app's Credential Manager entry is `localhost:<test port>`
 *   5. Playwright (`e2e/playwright.config.ts`); extra arguments are passed to it
 *
 * Needs Windows, Docker and Rust. Never part of `pnpm test`, Turbo or CI.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createWriteStream, mkdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  apiEnv,
  apiUrl,
  appBuildEnv,
  assertLocalServices,
  choosePort,
  credentialTarget,
  suiteEnv,
} from "./config";

const desktopDir = fileURLToPath(new URL("../..", import.meta.url));
const repoDir = resolve(desktopDir, "../..");
const apiDir = join(repoDir, "apps/api");
const composeFile = join(apiDir, "docker-compose.test.yml");
const outputDir = join(desktopDir, "e2e/.output");
const targetDir = join(desktopDir, "src-tauri/target/e2e");
const appPath = join(targetDir, "debug/footconnect-dashboard.exe");

const DATABASE_NAME = "footconnect_e2e";
const API_PORTS = [4100, 4101, 4102, 4103, 4104];
const CDP_PORTS = [9333, 9334, 9335, 9336, 9337];
const API_START_TIMEOUT_MS = 60_000;

function step(message: string): void {
  console.log(`\n[e2e] ${message}`);
}

/** Runs a command to completion with its output shown; throws when it fails. */
function run(command: string, args: string[], options: { cwd?: string; env?: Record<string, string> } = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? desktopDir,
    env: { ...process.env, ...options.env },
    stdio: "inherit",
    shell: true,
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} exited with ${result.status ?? result.signal}`);
  }
}

/** Runs a command and returns its output; throws when it fails. */
function capture(command: string, args: string[]): string {
  const result = spawnSync(command, args, { encoding: "utf8", shell: true });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} exited with ${result.status ?? result.signal}`);
  }
  return result.stdout;
}

const compose = (...args: string[]) => ["compose", "-f", `"${composeFile}"`, ...args];

function isPortFree(port: number): Promise<boolean> {
  return new Promise((done) => {
    const server = createServer();
    server.once("error", () => done(false));
    // No host: listens on every interface, so a port taken on any of them reads as busy.
    server.listen(port, () => server.close(() => done(true)));
  });
}

function killTree(child: ChildProcess): void {
  if (child.pid && child.exitCode === null) {
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  }
}

function psql(sql: string): void {
  run("docker", compose("exec", "-T", "postgres", "psql", "-U", "test", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", `"${sql}"`));
}

const dropDatabase = () => psql(`DROP DATABASE IF EXISTS ${DATABASE_NAME} WITH (FORCE)`);

async function waitForApi(url: string, api: ChildProcess): Promise<void> {
  const deadline = Date.now() + API_START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (api.exitCode !== null) throw new Error(`The API exited with ${api.exitCode}; see e2e/.output/api.log`);
    try {
      const response = await fetch(`${url}/health`);
      if (response.ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((wait) => setTimeout(wait, 500));
  }
  throw new Error(`The API did not answer at ${url}/health within ${API_START_TIMEOUT_MS / 1000}s`);
}

async function main(): Promise<number> {
  if (process.platform !== "win32") {
    throw new Error("The desktop end-to-end suite runs on Windows only (WebView2 and Credential Manager).");
  }

  const apiPort = await choosePort(API_PORTS, isPortFree);
  const cdpPort = await choosePort(CDP_PORTS, isPortFree);
  const env = apiEnv({ apiPort, databaseName: DATABASE_NAME });
  assertLocalServices(env);
  const baseUrl = apiUrl(apiPort);
  const profileDir = join(tmpdir(), `footconnect-e2e-webview-${process.pid}`);
  mkdirSync(outputDir, { recursive: true });

  const cleanups: Array<[string, () => void]> = [];
  const teardown = () => {
    for (const [label, cleanup] of cleanups.reverse()) {
      try {
        cleanup();
      } catch (error) {
        console.warn(`[e2e] Teardown step "${label}" failed:`, error);
      }
    }
    cleanups.length = 0;
  };
  process.once("SIGINT", () => {
    teardown();
    process.exit(130);
  });

  try {
    step(`API on ${baseUrl}, WebView2 debug port ${cdpPort}`);

    step("Building the app (debug, test API baked in)");
    run("pnpm", ["exec", "tauri", "build", "--debug", "--no-bundle"], {
      env: appBuildEnv({ apiPort, targetDir }),
    });

    step("Starting the Docker services");
    // Leave the containers as they were: stop them afterwards only if this run started them.
    const wasRunning = capture("docker", compose("ps", "--status", "running", "-q", "postgres")).trim() !== "";
    run("docker", compose("up", "-d", "--wait"));
    if (!wasRunning) {
      cleanups.push(["stop Docker services", () => run("docker", compose("stop"))]);
    }

    step(`Creating, migrating and seeding ${DATABASE_NAME}`);
    dropDatabase();
    cleanups.push(["drop database", dropDatabase]);
    psql(`CREATE DATABASE ${DATABASE_NAME}`);
    run("pnpm", ["exec", "prisma", "migrate", "deploy"], { cwd: apiDir, env });
    run("pnpm", ["exec", "tsx", "prisma/seed.ts", "--confirm"], { cwd: apiDir, env });

    step("Starting the API");
    const apiLog = createWriteStream(join(outputDir, "api.log"));
    const api = spawn("pnpm", ["exec", "tsx", "src/main.ts"], {
      cwd: apiDir,
      env: { ...process.env, ...env },
      shell: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    api.stdout?.pipe(apiLog);
    api.stderr?.pipe(apiLog);
    cleanups.push(["stop the API", () => killTree(api)]);
    await waitForApi(baseUrl, api);

    const target = credentialTarget(baseUrl);
    cleanups.push(["delete the test session", () => void spawnSync("cmdkey", [`/delete:${target}`], { stdio: "ignore" })]);
    cleanups.push(["delete the WebView2 profile", () => rmSync(profileDir, { recursive: true, force: true })]);

    step("Running Playwright");
    const playwright = spawnSync(
      "pnpm",
      ["exec", "playwright", "test", "-c", "e2e/playwright.config.ts", ...process.argv.slice(2)],
      {
        cwd: desktopDir,
        env: { ...process.env, ...suiteEnv({ appPath, apiUrl: baseUrl, cdpPort, profileDir }) },
        stdio: "inherit",
        shell: true,
      },
    );
    return playwright.status ?? 1;
  } finally {
    step("Tearing down");
    teardown();
  }
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(`\n[e2e] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  },
);
