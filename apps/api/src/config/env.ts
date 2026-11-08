import { config } from "dotenv";
import { resolve } from "node:path";
import { z } from "zod";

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

const DEV_ACCESS_SECRET = "dev-access-secret-change-me";
const DEV_REFRESH_SECRET = "dev-refresh-secret-change-me";

export const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  API_PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url().transform(normalizeDatabaseUrl),
  DIRECT_URL: z.string().url().transform(normalizeDirectUrl),
  SUPABASE_URL: z
    .string()
    .default("https://apiswjgjohijnbrqkows.supabase.co"),
  SUPABASE_ANON_KEY: z
    .string()
    .default("sb_publishable_7feHVYSEMewvkRaYTCwsLw_MbOk0PV4"),
  SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .default("sb_publishable_7feHVYSEMewvkRaYTCwsLw_MbOk0PV4"),
  UPSTASH_REDIS_REST_URL: z
    .string()
    .default("https://loyal-herring-44337.upstash.io"),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
  REDIS_URL: z.string().url(),

  // Auth. Defaults let dev/test run out of the box; OVERRIDE these in production.
  JWT_ACCESS_SECRET: z.string().default(DEV_ACCESS_SECRET),
  JWT_REFRESH_SECRET: z.string().default(DEV_REFRESH_SECRET),
  ACCESS_TOKEN_TTL: z.string().default("15m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),

  // CORS / cookies.
  // Comma-separated list of allowed origins (Next dev :3000, Expo web :8081).
  CORS_ORIGIN: z
    .string()
    .default("http://localhost:3000,http://localhost:8081"),
  COOKIE_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
}).superRefine((e, ctx) => {
  if (e.NODE_ENV !== "production") return;
  // Defaults apply when the variable is missing, so equality with the default covers both cases.
  for (const [key, dev] of [
    ["JWT_ACCESS_SECRET", DEV_ACCESS_SECRET],
    ["JWT_REFRESH_SECRET", DEV_REFRESH_SECRET],
  ] as const) {
    if (e[key] === dev) {
      ctx.addIssue({
        code: "custom",
        path: [key],
        message: `${key} must be set to a real secret in production (missing or still the development default)`,
      });
    }
  }
});

// Unit tests import modules that transitively load this file but never touch
// the database or Redis. Under NODE_ENV=test (set by vitest), fill in inert
// placeholders for the connection settings that have no default so tests run
// without a .env (e.g. in CI). Real values, when present, always win.
const TEST_PLACEHOLDERS: Record<string, string> = {
  DATABASE_URL: "postgresql://test:test@localhost:5432/footconnect_test",
  DIRECT_URL: "postgresql://test:test@localhost:5432/footconnect_test",
  UPSTASH_REDIS_REST_TOKEN: "test-token",
  REDIS_URL: "redis://localhost:6379",
};

const rawEnv: NodeJS.ProcessEnv =
  process.env.NODE_ENV === "test"
    ? { ...TEST_PLACEHOLDERS, ...process.env }
    : process.env;

export const env = envSchema.parse(rawEnv);
process.env.DATABASE_URL = env.DATABASE_URL;
process.env.DIRECT_URL = env.DIRECT_URL;
process.env.SUPABASE_URL = env.SUPABASE_URL;
process.env.SUPABASE_ANON_KEY = env.SUPABASE_ANON_KEY;
process.env.SUPABASE_PUBLISHABLE_KEY = env.SUPABASE_PUBLISHABLE_KEY;
export type Env = z.infer<typeof envSchema>;
