/**
 * `pnpm --filter @footconnect/desktop test:e2e` (#137). Brings up a throwaway world, runs the
 * Playwright suite against the real desktop app over WebView2's debug port, then tears it all down,
 * even when a step or a test fails:
 *
 *   1. at the same time: a debug build of the app with the test API baked in (its own Cargo target
 *      folder), and the world it talks to: the integration-test Docker services, a fresh database
 *      migrated and seeded (`docs/seed-accounts.md`), and the API on a test port, so the app's
 *      Credential Manager entry is `localhost:<test port>`
 *   2. the app, once: every test drives this one window
 *   3. Playwright (`e2e/playwright.config.ts`); extra arguments are passed to it
 *
 * Needs Windows, Docker and Rust. Never part of `pnpm test`, Turbo or CI.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createWriteStream, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  apiEnv,
  apiUrl,
  appBuildEnv,
  appIdentifier,
  appLaunchEnv,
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

// One database per run: another checkout may be running the suite at the same time.
const DATABASE_NAME = `footconnect_e2e_${process.pid}`;
const API_PORTS = [4100, 4101, 4102, 4103, 4104];
const CDP_PORTS = [9333, 9334, 9335, 9336, 9337];
const API_START_TIMEOUT_MS = 60_000;

const APP_START_TIMEOUT_MS = 30_000;

const startedAt = Date.now();

function step(message: string): void {
  console.log(`[e2e] ${((Date.now() - startedAt) / 1000).toFixed(0).padStart(3)}s  ${message}`);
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

/** The setup commands still running, so that one failing never leaves the other behind. */
const setupCommands = new Set<ChildProcess>();

/** Runs a setup command beside the others. Its output is shown only when it fails. */
function runQuietly(command: string, args: string[], options: { cwd?: string; env?: Record<string, string> } = {}) {
  return new Promise<void>((done, fail) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? desktopDir,
      env: { ...process.env, ...options.env },
      stdio: ["ignore", "pipe", "pipe"],
      shell: true,
    });
    setupCommands.add(child);
    let output = "";
    child.stdout.on("data", (chunk) => (output += String(chunk)));
    child.stderr.on("data", (chunk) => (output += String(chunk)));
    child.once("error", fail);
    child.once("close", (code) => {
      setupCommands.delete(child);
      if (code === 0) done();
      else fail(new Error(`${command} ${args.join(" ")} exited with ${code}\n${output}`));
    });
  });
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

/** Holds the port until the API takes it over, minutes later, so a run started meanwhile picks another. */
function reservePort(port: number): Promise<() => Promise<void>> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once("error", fail);
    server.listen(port, () => done(() => new Promise((closed) => server.close(() => closed()))));
  });
}

function killTree(child: ChildProcess): void {
  if (child.pid && child.exitCode === null) {
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  }
}

const psql = (sql: string) =>
  compose("exec", "-T", "postgres", "psql", "-q", "-U", "test", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", `"${sql}"`);

const DROP_DATABASE = `DROP DATABASE IF EXISTS ${DATABASE_NAME} WITH (FORCE)`;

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

/** Waits until the app's window answers on WebView2's debug port. */
async function waitForApp(cdpPort: number, app: ChildProcess): Promise<void> {
  const deadline = Date.now() + APP_START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (app.exitCode !== null) throw new Error(`The app exited with ${app.exitCode} before it opened.`);
    const response = await fetch(`http://127.0.0.1:${cdpPort}/json/version`).catch(() => null);
    if (response?.ok) return;
    await new Promise((wait) => setTimeout(wait, 100));
  }
  throw new Error(`The app did not open within ${APP_START_TIMEOUT_MS / 1000}s`);
}

async function main(): Promise<number> {
  if (process.platform !== "win32") {
    throw new Error("The desktop end-to-end suite runs on Windows only (WebView2 and Credential Manager).");
  }

  const apiPort = await choosePort(API_PORTS, isPortFree);
  const releaseApiPort = await reservePort(apiPort);
  const env = apiEnv({ apiPort, databaseName: DATABASE_NAME });
  assertLocalServices(env);
  const baseUrl = apiUrl(apiPort);
  const profileDir = join(tmpdir(), `footconnect-e2e-webview-${process.pid}`);
  mkdirSync(outputDir, { recursive: true });

  const cleanups: Array<[string, () => void]> = [];
  const teardown = () => {
    for (const child of setupCommands) killTree(child);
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
    step(`API on ${baseUrl}, database ${DATABASE_NAME}`);
    const buildApp = async () => {
      const identifierConfig = join(outputDir, "tauri.identifier.json");
      writeFileSync(identifierConfig, JSON.stringify({ identifier: appIdentifier(apiPort) }));
      await runQuietly(
        "pnpm",
        [
          ...["exec", "tauri", "build", "--debug", "--no-bundle"],
          ...["--config", "e2e/runner/tauri.e2e.conf.json", "--config", `"${identifierConfig}"`],
        ],
        { env: appBuildEnv({ apiPort, targetDir }) },
      );
      step("App built");
    };

    const startApi = async () => {
      // Leave the containers as they were: stop them afterwards only if this run started them.
      const wasRunning = capture("docker", compose("ps", "--status", "running", "-q", "postgres")).trim() !== "";
      if (!wasRunning) {
        cleanups.push(["stop Docker services", () => run("docker", compose("stop"))]);
      }
      await runQuietly("docker", compose("up", "-d", "--wait"));

      cleanups.push(["drop database", () => run("docker", psql(DROP_DATABASE))]);
      await runQuietly("docker", psql(DROP_DATABASE));
      await runQuietly("docker", psql(`CREATE DATABASE ${DATABASE_NAME}`));
      await runQuietly("pnpm", ["exec", "prisma", "migrate", "deploy"], { cwd: apiDir, env });
      await runQuietly("pnpm", ["exec", "tsx", "prisma/seed.ts", "--confirm"], { cwd: apiDir, env });
      step(`${DATABASE_NAME} migrated and seeded`);

      const apiLog = createWriteStream(join(outputDir, "api.log"));
      await releaseApiPort();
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
      step("API ready");
    };

    step("Building the app, and starting the database and the API");
    await Promise.all([buildApp(), startApi()]);

    const target = credentialTarget(baseUrl);
    const deleteSession = () => void spawnSync("cmdkey", [`/delete:${target}`], { stdio: "ignore" });
    deleteSession();
    cleanups.push(["delete the test session", deleteSession]);
    // Tauri makes this one, empty, for each identifier.
    const dataDir = join(process.env.LOCALAPPDATA!, appIdentifier(apiPort));
    cleanups.push([
      "delete the app's folders",
      // WebView2 lets go of its files a moment after the app closes.
      () => {
        for (const dir of [profileDir, dataDir]) {
          rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
        }
      },
    ]);

    step("Opening the app: one window for every test. Leave it open until the suite ends.");
    const cdpPort = await choosePort(CDP_PORTS, isPortFree);
    const app = spawn(appPath, [], {
      env: { ...process.env, ...appLaunchEnv({ cdpPort, profileDir }) },
      stdio: "ignore",
    });
    cleanups.push(["close the app", () => killTree(app)]);
    await waitForApp(cdpPort, app);

    step("Running Playwright");
    const playwright = spawnSync(
      "pnpm",
      ["exec", "playwright", "test", "-c", "e2e/playwright.config.ts", ...process.argv.slice(2)],
      {
        cwd: desktopDir,
        env: { ...process.env, ...suiteEnv({ apiUrl: baseUrl, cdpPort, appPath }) },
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
