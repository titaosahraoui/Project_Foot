import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { envSchema } from "./env";

const base = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  DIRECT_URL: "postgresql://u:p@localhost:5432/db",
  REDIS_URL: "redis://localhost:6379",
};
const real = { JWT_ACCESS_SECRET: "a-real-access-secret", JWT_REFRESH_SECRET: "a-real-refresh-secret" };
const TEST_REDIS_URL = "rediss://default:pw@loyal-herring-44337.upstash.io:6379";

describe("token secrets", () => {
  it("production without secrets fails", () => {
    const r = envSchema.safeParse({ ...base, NODE_ENV: "production" });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain("JWT_ACCESS_SECRET");
    expect(JSON.stringify(r.error?.issues)).toContain("JWT_REFRESH_SECRET");
  });
  it("production with a default secret fails", () => {
    const r = envSchema.safeParse({ ...base, ...real, NODE_ENV: "production", JWT_REFRESH_SECRET: "dev-refresh-secret-change-me" });
    expect(r.success).toBe(false);
  });
  it("production with a blank secret fails", () => {
    const r = envSchema.safeParse({ ...base, ...real, NODE_ENV: "production", JWT_ACCESS_SECRET: "" });
    expect(r.success).toBe(false);
  });
  it("production with real secrets passes", () => {
    expect(envSchema.safeParse({ ...base, ...real, NODE_ENV: "production" }).success).toBe(true);
  });
  it.each(["development", "test"])("%s without secrets passes", (NODE_ENV) => {
    expect(envSchema.safeParse({ ...base, NODE_ENV }).success).toBe(true);
  });
});

describe("Redis", () => {
  it("production pointed at the shared test Redis fails", () => {
    const r = envSchema.safeParse({ ...base, ...real, NODE_ENV: "production", REDIS_URL: TEST_REDIS_URL });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain("REDIS_URL");
  });
  it("production with its own Redis passes", () => {
    const r = envSchema.safeParse({ ...base, ...real, NODE_ENV: "production", REDIS_URL: "redis://red-pilot:6379" });
    expect(r.success).toBe(true);
  });
  it("development may use the shared test Redis", () => {
    expect(envSchema.safeParse({ ...base, NODE_ENV: "development", REDIS_URL: TEST_REDIS_URL }).success).toBe(true);
  });
  it("no longer reads Upstash REST settings", () => {
    const parsed = envSchema.parse(base) as Record<string, unknown>;
    expect(parsed.UPSTASH_REDIS_REST_URL).toBeUndefined();
    expect(parsed.UPSTASH_REDIS_REST_TOKEN).toBeUndefined();
  });
});

describe("RUN_WORKER_IN_PROCESS", () => {
  it("defaults to off", () => {
    expect(envSchema.parse(base).RUN_WORKER_IN_PROCESS).toBe(false);
  });
  it.each([["true", true], ["false", false]])("reads %s", (value, expected) => {
    expect(envSchema.parse({ ...base, RUN_WORKER_IN_PROCESS: value }).RUN_WORKER_IN_PROCESS).toBe(expected);
  });
  it("rejects anything else", () => {
    expect(envSchema.safeParse({ ...base, RUN_WORKER_IN_PROCESS: "yes" }).success).toBe(false);
  });
});

describe("OPEN_CITIES", () => {
  it.each([["missing", {}], ["blank", { OPEN_CITIES: " " }]])("opens Algiers only when it is %s", (_name, setting) => {
    expect(envSchema.parse({ ...base, ...setting }).OPEN_CITIES).toEqual(["ALGIERS"]);
  });
  it("reads a comma-separated list", () => {
    expect(envSchema.parse({ ...base, OPEN_CITIES: "ALGIERS, ORAN" }).OPEN_CITIES).toEqual(["ALGIERS", "ORAN"]);
  });
  it.each(["ALGIERS,PARIS", "ALGIERS,ALGIERS"])("refuses %s", (OPEN_CITIES) => {
    expect(envSchema.safeParse({ ...base, OPEN_CITIES }).success).toBe(false);
  });
});

describe("Google and Apple sign-in", () => {
  const privateKey = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({
    type: "pkcs8",
    format: "pem",
  }) as string;
  const google = { GOOGLE_SIGN_IN_PLATFORMS: "android, ios", GOOGLE_CLIENT_IDS: "one, two" };
  const apple = {
    APPLE_SIGN_IN_PLATFORMS: "ios",
    APPLE_BUNDLE_ID: "com.footconnect.mobile",
    APPLE_TEAM_ID: "TEAM123456",
    APPLE_KEY_ID: "KEY1234567",
    // As a hosting dashboard keeps it, on one line.
    APPLE_PRIVATE_KEY: privateKey.replaceAll("\n", "\\n"),
    APPLE_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32).toString("base64"),
  };
  const refusedFor = (settings: object) =>
    envSchema.safeParse({ ...base, ...settings }).error?.issues.map((issue) => issue.path[0]);

  it("are off by default, and blank settings change nothing", () => {
    for (const settings of [{}, { GOOGLE_SIGN_IN_PLATFORMS: "", APPLE_SIGN_IN_PLATFORMS: " ", APPLE_BUNDLE_ID: "" }]) {
      const parsed = envSchema.parse({ ...base, ...real, NODE_ENV: "production", ...settings });
      expect(parsed.GOOGLE_SIGN_IN_PLATFORMS).toEqual([]);
      expect(parsed.APPLE_SIGN_IN_PLATFORMS).toEqual([]);
    }
  });

  it("can be on in production once they are set up", () => {
    const parsed = envSchema.parse({ ...base, ...real, NODE_ENV: "production", ...google, ...apple });
    expect(parsed.GOOGLE_SIGN_IN_PLATFORMS).toEqual(["android", "ios"]);
    expect(parsed.GOOGLE_CLIENT_IDS).toEqual(["one", "two"]);
    expect(parsed.APPLE_PRIVATE_KEY).toBe(privateKey.trim());
  });

  it.each<[string, object, string]>([
    ["Google without client IDs", { ...google, GOOGLE_CLIENT_IDS: "" }, "GOOGLE_CLIENT_IDS"],
    ["an unknown platform", { ...google, GOOGLE_SIGN_IN_PLATFORMS: "web" }, "GOOGLE_SIGN_IN_PLATFORMS"],
    ["Apple on Android", { ...apple, APPLE_SIGN_IN_PLATFORMS: "android" }, "APPLE_SIGN_IN_PLATFORMS"],
    ["Apple without the app's identifier", { ...apple, APPLE_BUNDLE_ID: "" }, "APPLE_BUNDLE_ID"],
    ["Expo Go as the app", { ...apple, APPLE_BUNDLE_ID: "host.exp.Exponent" }, "APPLE_BUNDLE_ID"],
    ["Apple without its team", { ...apple, APPLE_TEAM_ID: "" }, "APPLE_TEAM_ID"],
    ["Apple with a broken key", { ...apple, APPLE_PRIVATE_KEY: "nonsense" }, "APPLE_PRIVATE_KEY"],
    ["Apple with a short encryption key", { ...apple, APPLE_TOKEN_ENCRYPTION_KEY: "c2hvcnQ=" }, "APPLE_TOKEN_ENCRYPTION_KEY"],
  ])("refuses %s", (_name, settings, key) => {
    expect(refusedFor(settings)).toEqual([key]);
  });

  it("accept Expo Go in the local world only", () => {
    const expoGo = { APPLE_SIGN_IN_PLATFORMS: "ios", APPLE_ACCEPT_EXPO_GO: "true" };
    expect(refusedFor(expoGo)).toBeUndefined();
    expect(refusedFor({ ...expoGo, ...real, NODE_ENV: "production" })).toEqual(["APPLE_ACCEPT_EXPO_GO"]);
    const remote = "postgresql://u:p@aws-1-eu-west-1.pooler.supabase.com:6543/postgres";
    expect(refusedFor({ ...expoGo, DATABASE_URL: remote })).toEqual(["APPLE_ACCEPT_EXPO_GO"]);
  });
});

describe("Supabase settings removed", () => {
  it("does not define SUPABASE_URL, SUPABASE_ANON_KEY, or SUPABASE_PUBLISHABLE_KEY in envSchema", () => {
    const parsed = envSchema.parse(base) as Record<string, unknown>;
    expect(parsed.SUPABASE_URL).toBeUndefined();
    expect(parsed.SUPABASE_ANON_KEY).toBeUndefined();
    expect(parsed.SUPABASE_PUBLISHABLE_KEY).toBeUndefined();
  });

  it("keeps database URL rewriting for the Supabase direct hostname", () => {
    const parsed = envSchema.parse({
      ...base,
      DATABASE_URL: "postgresql://postgres:pass@db.apiswjgjohijnbrqkows.supabase.co:5432/postgres",
      DIRECT_URL: "postgresql://postgres:pass@db.apiswjgjohijnbrqkows.supabase.co:5432/postgres",
    });
    expect(parsed.DATABASE_URL).toContain("aws-1-eu-west-1.pooler.supabase.com:6543");
    expect(parsed.DIRECT_URL).toContain("aws-1-eu-west-1.pooler.supabase.com:5432");
  });
});

describe("push", () => {
  const on = { PUSH_PLATFORMS: "ios,android" };

  it("is off unless it is switched on", () => {
    const env = envSchema.parse(base);
    expect(env.PUSH_PLATFORMS).toEqual([]);
    expect(env.PUSH_LOG_ONLY).toBe(false);
  });
  it("needs Expo's access token", () => {
    expect(JSON.stringify(envSchema.safeParse({ ...base, ...on }).error?.issues)).toContain("EXPO_ACCESS_TOKEN");
    expect(envSchema.parse({ ...base, ...on, EXPO_ACCESS_TOKEN: "token" }).PUSH_PLATFORMS).toEqual(["ios", "android"]);
  });
  it("rejects a platform it doesn't know", () => {
    expect(envSchema.safeParse({ ...base, PUSH_PLATFORMS: "web", EXPO_ACCESS_TOKEN: "token" }).success).toBe(false);
  });
  it.each([
    ["in production", { ...real, NODE_ENV: "production" }],
    ["with a database on another computer", { DATABASE_URL: "postgresql://u:p@db.example.com:5432/db" }],
  ])("can't be written to the log %s, where it would swallow real pushes", (_name, setting) => {
    const result = envSchema.safeParse({ ...base, ...on, PUSH_LOG_ONLY: "true", ...setting });
    expect(JSON.stringify(result.error?.issues)).toContain("PUSH_LOG_ONLY");
  });
  it("can be written to the log on this computer, without a token", () => {
    expect(envSchema.parse({ ...base, ...on, PUSH_LOG_ONLY: "true" }).PUSH_LOG_ONLY).toBe(true);
  });
});
