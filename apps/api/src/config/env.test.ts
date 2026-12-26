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
