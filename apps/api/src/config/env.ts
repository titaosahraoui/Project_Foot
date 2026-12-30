import { config } from "dotenv";
import { createPrivateKey } from "node:crypto";
import { resolve } from "node:path";
import { z } from "zod";
import { citySchema, DEFAULT_CITY, mobilePlatformSchema, type City } from "@footconnect/shared";
import { assertLocalServices } from "../dev/local-only";

// Load the monorepo-root .env (cwd is the api package dir when run via pnpm/turbo),
// then fall back to any local .env / process environment.
config({ path: resolve(process.cwd(), "../../.env") });
config();

function normalizeDatabaseUrl(rawUrl: string): string {
  // If the direct Supabase IPv6-only hostname is used, rewrite to the IPv4-compatible Supabase pooler
  if (rawUrl.includes("db.apiswjgjohijnbrqkows.supabase.co")) {
    try {
      const parsed = new URL(rawUrl);
      parsed.hostname = "aws-1-eu-west-1.pooler.supabase.com";
      parsed.port = "6543";
      if (parsed.username && !parsed.username.includes(".")) {
        parsed.username = `${parsed.username}.apiswjgjohijnbrqkows`;
      }
      if (!parsed.searchParams.has("sslmode")) {
        parsed.searchParams.set("sslmode", "require");
      }
      if (!parsed.searchParams.has("pgbouncer")) {
        parsed.searchParams.set("pgbouncer", "true");
      }
      return parsed.toString();
    } catch {
      return rawUrl
        .replace(
          /postgres(:[^@]+)?@db\.apiswjgjohijnbrqkows\.supabase\.co(:5432)?/,
          "postgres.apiswjgjohijnbrqkows$1@aws-1-eu-west-1.pooler.supabase.com:6543",
        )
        .concat(
          rawUrl.includes("sslmode=")
            ? ""
            : rawUrl.includes("?")
              ? "&sslmode=require&pgbouncer=true"
              : "?sslmode=require&pgbouncer=true",
        );
    }
  }
  return rawUrl;
}

function normalizeDirectUrl(rawUrl: string): string {
  if (rawUrl.includes("db.apiswjgjohijnbrqkows.supabase.co")) {
    try {
      const parsed = new URL(rawUrl);
      parsed.hostname = "aws-1-eu-west-1.pooler.supabase.com";
      parsed.port = "5432";
      if (parsed.username && !parsed.username.includes(".")) {
        parsed.username = `${parsed.username}.apiswjgjohijnbrqkows`;
      }
      if (!parsed.searchParams.has("sslmode")) {
        parsed.searchParams.set("sslmode", "require");
      }
      return parsed.toString();
    } catch {
      return rawUrl
        .replace(
          /postgres(:[^@]+)?@db\.apiswjgjohijnbrqkows\.supabase\.co(:5432)?/,
          "postgres.apiswjgjohijnbrqkows$1@aws-1-eu-west-1.pooler.supabase.com:5432",
        )
        .concat(
          rawUrl.includes("sslmode=")
            ? ""
            : rawUrl.includes("?")
              ? "&sslmode=require"
              : "?sslmode=require",
        );
    }
  }
  return rawUrl;
}

/** A comma-separated list of cities. Missing or blank means Algiers only. */
const openCitiesSchema = z
  .string()
  .default("")
  .transform((value): string[] => (value.trim() ? value.split(",").map((city) => city.trim()) : [DEFAULT_CITY]))
  .pipe(
    z.array(citySchema).refine((cities: City[]) => new Set(cities).size === cities.length, {
      message: "OPEN_CITIES must list each city once",
    }),
  );

const listSchema = z
  .string()
  .default("")
  .transform((value) => value.split(",").map((item) => item.trim()).filter(Boolean));

const flagSchema = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

/** Expo Go signs in to Apple as itself, whichever project it has open. */
export const EXPO_GO_AUDIENCE = "host.exp.Exponent";

const DEV_ACCESS_SECRET = "dev-access-secret-change-me";
const DEV_REFRESH_SECRET = "dev-refresh-secret-change-me";
// Host of the shared test Redis (Upstash). Development may use it; production must not.
const TEST_REDIS_HOST = "loyal-herring-44337.upstash.io";

function isEcPrivateKey(pem: string): boolean {
  try {
    return createPrivateKey(pem).asymmetricKeyType === "ec";
  } catch {
    return false;
  }
}

export const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  API_PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url().transform(normalizeDatabaseUrl),
  DIRECT_URL: z.string().url().transform(normalizeDirectUrl),
  REDIS_URL: z.string().url(),

  // Auth. Defaults let dev/test run out of the box; OVERRIDE these in production.
  JWT_ACCESS_SECRET: z.string().default(DEV_ACCESS_SECRET),
  JWT_REFRESH_SECRET: z.string().default(DEV_REFRESH_SECRET),
  ACCESS_TOKEN_TTL: z.string().default("15m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),

  // CORS.
  // Comma-separated list of allowed origins (Expo web :8081, desktop webview).
  CORS_ORIGIN: z
    .string()
    .default("http://localhost:8081,http://tauri.localhost"),

  // Run the lifecycle worker inside the API process (hosts with no background workers,
  // such as Render's free plan). Off by default: normally the worker is its own process.
  RUN_WORKER_IN_PROCESS: flagSchema,

  // Cities Players and Teams can choose. The app shows the others as "Coming soon".
  OPEN_CITIES: openCitiesSchema,

  // Google and Apple sign-in, off by default. The platforms each is on for: ios, android.
  // How to switch one on: docs/operations/pilot-api.md.
  GOOGLE_SIGN_IN_PLATFORMS: listSchema.pipe(z.array(mobilePlatformSchema)),
  APPLE_SIGN_IN_PLATFORMS: listSchema.pipe(z.array(z.literal("ios"))),
  // The OAuth client IDs an identity token may be made for.
  GOOGLE_CLIENT_IDS: listSchema,
  // The app's identifier at Apple, and the key that exchanges and revokes tokens. All or none.
  APPLE_BUNDLE_ID: z.string().trim().default(""),
  APPLE_TEAM_ID: z.string().trim().default(""),
  APPLE_KEY_ID: z.string().trim().default(""),
  APPLE_PRIVATE_KEY: z.string().default("").transform((key) => key.replaceAll("\\n", "\n").trim()),
  // Encrypts Apple's refresh tokens in the database: 32 random bytes in base64.
  APPLE_TOKEN_ENCRYPTION_KEY: z.string().trim().default(""),
  // Accept sign-ins made in Expo Go, where any developer's app can make one. Local world only.
  APPLE_ACCEPT_EXPO_GO: flagSchema,

  // Push notifications, off by default. The platforms this process sends to: ios, android. One with
  // push off still writes what there is to send, for a process that has it on.
  // How to switch it on: docs/operations/pilot-api.md.
  PUSH_PLATFORMS: listSchema.pipe(z.array(mobilePlatformSchema)),
  // From the Expo account that owns the app. Expo refuses pushes without it.
  EXPO_ACCESS_TOKEN: z.string().trim().default(""),
  // Write pushes to the log instead of sending them. Local world only: they count as sent.
  PUSH_LOG_ONLY: flagSchema,

  // Sign-in / register / refresh rate limits (sliding window). The email limit also covers a
  // signed-in account giving its password, to change it or to delete the account.
  AUTH_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
  AUTH_RATE_LIMIT_PER_EMAIL: z.coerce.number().int().positive().default(10),
  AUTH_RATE_LIMIT_PER_IP: z.coerce.number().int().positive().default(30),
  // Invitations a Captain can send in the same window, whether or not they find a Player.
  INVITE_RATE_LIMIT_PER_CAPTAIN: z.coerce.number().int().positive().default(10),
  // Team codes a Player can try in the same window, whether or not they work.
  TEAM_CODE_RATE_LIMIT_PER_PLAYER: z.coerce.number().int().positive().default(10),
  RATE_LIMIT_KEY_PREFIX: z.string().min(1).default("rl:auth"),
}).superRefine((e, ctx) => {
  const refuse = (key: string, message: string) =>
    ctx.addIssue({ code: "custom", path: [key], message: `${key} ${message}` });
  const refuseOutsideLocalWorld = (key: string) => {
    try {
      if (e.NODE_ENV === "production") throw new Error("This is production.");
      assertLocalServices(e);
    } catch (error) {
      refuse(key, `is for the local world only. ${(error as Error).message}`);
    }
  };

  if (e.GOOGLE_SIGN_IN_PLATFORMS.length > 0 && e.GOOGLE_CLIENT_IDS.length === 0) {
    refuse("GOOGLE_CLIENT_IDS", "must be set while Google sign-in is on");
  }
  if (e.APPLE_SIGN_IN_PLATFORMS.length > 0 && !e.APPLE_BUNDLE_ID && !e.APPLE_ACCEPT_EXPO_GO) {
    refuse("APPLE_BUNDLE_ID", "must be set while Apple sign-in is on");
  }
  if (e.APPLE_BUNDLE_ID === EXPO_GO_AUDIENCE) refuse("APPLE_BUNDLE_ID", "must be our own app's, not Expo Go's");
  if (e.APPLE_BUNDLE_ID) {
    for (const key of ["APPLE_TEAM_ID", "APPLE_KEY_ID"] as const) {
      if (!e[key]) refuse(key, "must be set with APPLE_BUNDLE_ID");
    }
    if (!isEcPrivateKey(e.APPLE_PRIVATE_KEY)) {
      refuse("APPLE_PRIVATE_KEY", "must be the contents of the .p8 file from Apple");
    }
    if (Buffer.from(e.APPLE_TOKEN_ENCRYPTION_KEY, "base64").length !== 32) {
      refuse("APPLE_TOKEN_ENCRYPTION_KEY", "must be 32 bytes in base64");
    }
  }
  if (e.APPLE_ACCEPT_EXPO_GO) refuseOutsideLocalWorld("APPLE_ACCEPT_EXPO_GO");

  if (e.PUSH_PLATFORMS.length > 0 && !e.EXPO_ACCESS_TOKEN && !e.PUSH_LOG_ONLY) {
    refuse("EXPO_ACCESS_TOKEN", "must be set while push is on");
  }
  if (e.PUSH_LOG_ONLY) refuseOutsideLocalWorld("PUSH_LOG_ONLY");

  if (e.NODE_ENV !== "production") return;
  // Defaults apply when the variable is missing; a blank value (`KEY=`) skips the default, so check it too.
  for (const [key, dev] of [
    ["JWT_ACCESS_SECRET", DEV_ACCESS_SECRET],
    ["JWT_REFRESH_SECRET", DEV_REFRESH_SECRET],
  ] as const) {
    if (!e[key].trim() || e[key] === dev) {
      ctx.addIssue({
        code: "custom",
        path: [key],
        message: `${key} must be set to a real secret in production (missing or still the development default)`,
      });
    }
  }
  if (e.REDIS_URL.includes(TEST_REDIS_HOST)) {
    ctx.addIssue({
      code: "custom",
      path: ["REDIS_URL"],
      message: "REDIS_URL must point at the environment's own Redis in production, not the shared test instance",
    });
  }
});

// Unit tests import modules that transitively load this file but never touch
// the database or Redis. Under NODE_ENV=test (set by vitest), fill in inert
// placeholders for the connection settings that have no default so tests run
// without a .env (e.g. in CI). Real values, when present, always win.
const TEST_PLACEHOLDERS: Record<string, string> = {
  DATABASE_URL: "postgresql://test:test@localhost:5432/footconnect_test",
  DIRECT_URL: "postgresql://test:test@localhost:5432/footconnect_test",
  REDIS_URL: "redis://localhost:6379",
};

const rawEnv: NodeJS.ProcessEnv =
  process.env.NODE_ENV === "test"
    ? { ...TEST_PLACEHOLDERS, ...process.env }
    : process.env;

export const env = envSchema.parse(rawEnv);
process.env.DATABASE_URL = env.DATABASE_URL;
process.env.DIRECT_URL = env.DIRECT_URL;
export type Env = z.infer<typeof envSchema>;
