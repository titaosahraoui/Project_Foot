import { config } from "dotenv";
import { resolve } from "node:path";
import { z } from "zod";
import { citySchema, DEFAULT_CITY, type City } from "@footconnect/shared";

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

const DEV_ACCESS_SECRET = "dev-access-secret-change-me";
const DEV_REFRESH_SECRET = "dev-refresh-secret-change-me";
// Host of the shared test Redis (Upstash). Development may use it; production must not.
const TEST_REDIS_HOST = "loyal-herring-44337.upstash.io";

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
  RUN_WORKER_IN_PROCESS: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),

  // Cities Players and Teams can choose. The app shows the others as "Coming soon".
  OPEN_CITIES: openCitiesSchema,

  // Sign-in / register / refresh rate limits (sliding window). The email limit also covers a
  // signed-in account giving its password, to change it or to delete the account.
  AUTH_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
  AUTH_RATE_LIMIT_PER_EMAIL: z.coerce.number().int().positive().default(10),
  AUTH_RATE_LIMIT_PER_IP: z.coerce.number().int().positive().default(30),
  // Invitations a Captain can send in the same window, whether or not they find a Player.
  INVITE_RATE_LIMIT_PER_CAPTAIN: z.coerce.number().int().positive().default(10),
  RATE_LIMIT_KEY_PREFIX: z.string().min(1).default("rl:auth"),
}).superRefine((e, ctx) => {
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
