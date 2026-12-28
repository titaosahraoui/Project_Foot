/**
 * The pure parts of the end-to-end runner (#137): which ports to use, the guard that keeps the
 * suite off Supabase and the shared test Redis, and the environments handed to the API, the app and Playwright.
 * `run.ts` does the side effects.
 */

/** The developer's own API port. Its Credential Manager entry (`localhost:4000`) is their session. */
export const DEVELOPER_API_PORT = 4000;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** The connection settings the API would use. Every one must point at this machine. */
export type ServiceUrls = {
  DATABASE_URL: string | undefined;
  DIRECT_URL: string | undefined;
  REDIS_URL: string | undefined;
};

/**
 * Refuses to run unless the database and Redis are both on localhost, so the suite can never
 * wipe the Supabase test database or touch the shared test Redis.
 */
export function assertLocalServices(urls: ServiceUrls): void {
  const names = ["DATABASE_URL", "DIRECT_URL", "REDIS_URL"] as const;
  for (const name of names) {
    const value = urls[name];
    let host: string;
    try {
      host = new URL(value ?? "").hostname;
    } catch {
      throw new Error(`Refusing to run: ${name} is missing or not a URL.`);
    }
    if (!LOCAL_HOSTS.has(host)) {
      throw new Error(`Refusing to run: ${name} points at ${host}, not localhost.`);
    }
  }
}

/** The integration-test containers (`apps/api/docker-compose.test.yml`). */
const POSTGRES_SERVER = "postgresql://test:test@localhost:54329";
const REDIS_URL = "redis://localhost:63799";

/** The installed webview's origin (`useHttpsScheme` is off). */
const WEBVIEW_ORIGIN = "http://tauri.localhost";

/** High enough that the suite's repeated sign-ins never meet the sign-in rate limit. */
const RELAXED_RATE_LIMIT = "10000";

function databaseUrl(databaseName: string): string {
  return `${POSTGRES_SERVER}/${databaseName}`;
}

/** The API, its migrations and the seed: development mode, the test port, local services only. */
export function apiEnv({ apiPort, databaseName }: { apiPort: number; databaseName: string }) {
  const url = databaseUrl(databaseName);
  return {
    NODE_ENV: "development",
    API_PORT: String(apiPort),
    DATABASE_URL: url,
    DIRECT_URL: url,
    REDIS_URL,
    CORS_ORIGIN: WEBVIEW_ORIGIN,
    AUTH_RATE_LIMIT_PER_EMAIL: RELAXED_RATE_LIMIT,
    AUTH_RATE_LIMIT_PER_IP: RELAXED_RATE_LIMIT,
    RATE_LIMIT_KEY_PREFIX: `rl:e2e:${apiPort}`,
  };
}

export function apiUrl(apiPort: number): string {
  return `http://localhost:${apiPort}`;
}

/**
 * `tauri build --debug`: the test API baked into the bundle, and a target folder of its own so
 * the e2e build and `tauri dev` do not keep rebuilding over each other.
 */
export function appBuildEnv({ apiPort, targetDir }: { apiPort: number; targetDir: string }) {
  return { VITE_API_URL: apiUrl(apiPort), CARGO_TARGET_DIR: targetDir };
}

/**
 * The app's identifier for this run. The app allows one instance per identifier, so without its own
 * the suite would only open a dashboard that is already running, installed or another checkout's.
 */
export function appIdentifier(apiPort: number): string {
  return `dz.footconnect.dashboard.e2e-${apiPort}`;
}

/**
 * Launching the app: WebView2 opens its debug port for Playwright, and uses its own profile so it
 * never shares a browser process (or its arguments) with a developer's running app.
 */
export function appLaunchEnv({ cdpPort, profileDir }: { cdpPort: number; profileDir: string }) {
  return {
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${cdpPort}`,
    WEBVIEW2_USER_DATA_FOLDER: profileDir,
  };
}

/** What the Playwright fixtures need from the runner, which has already opened the app. */
export type SuiteSettings = {
  apiUrl: string;
  cdpPort: number;
  /** To start the app a second time, which must only open the window that is already there. */
  appPath: string;
};

export function suiteEnv(settings: SuiteSettings): Record<string, string> {
  return {
    FOOTCONNECT_E2E_API_URL: settings.apiUrl,
    FOOTCONNECT_E2E_CDP_PORT: String(settings.cdpPort),
    FOOTCONNECT_E2E_APP_PATH: settings.appPath,
  };
}

export function readSuiteSettings(env: Record<string, string | undefined>): SuiteSettings {
  const apiUrlValue = env.FOOTCONNECT_E2E_API_URL;
  const cdpPort = Number(env.FOOTCONNECT_E2E_CDP_PORT);
  const appPath = env.FOOTCONNECT_E2E_APP_PATH;
  if (!apiUrlValue || !Number.isInteger(cdpPort) || !appPath) {
    throw new Error(
      "The end-to-end suite runs through its runner: pnpm --filter @footconnect/desktop test:e2e",
    );
  }
  return { apiUrl: apiUrlValue, cdpPort, appPath };
}

/** The Credential Manager service, as in `src-tauri/src/credentials.rs`. */
const CREDENTIAL_SERVICE = "FootConnect";

/**
 * The generic credential's target name: the account (the API host, see `src/lib/credentials.ts`),
 * a dot, then the service. This is how `windows-native-keyring-store` names entries.
 */
export function credentialTarget(apiBaseUrl: string): string {
  return `${new URL(apiBaseUrl).host}.${CREDENTIAL_SERVICE}`;
}

/**
 * Whether `cmdkey /list:<target>` listed the entry. The header line names the target once; each
 * listed entry names it again. Counting avoids depending on cmdkey's localised labels.
 */
export function credentialListed(output: string, target: string): boolean {
  return output.split(target).length - 1 >= 2;
}

/** Takes the first candidate port that is free, never the developer's API port. */
export async function choosePort(
  candidates: readonly number[],
  isFree: (port: number) => Promise<boolean>,
): Promise<number> {
  for (const port of candidates) {
    if (port === DEVELOPER_API_PORT) continue;
    if (await isFree(port)) return port;
  }
  throw new Error(`No free port among ${candidates.join(", ")}.`);
}
