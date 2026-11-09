import { describe, expect, it } from "vitest";
import { envSchema } from "./env";

const base = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  DIRECT_URL: "postgresql://u:p@localhost:5432/db",
  UPSTASH_REDIS_REST_TOKEN: "t",
  REDIS_URL: "redis://localhost:6379",
};
const real = { JWT_ACCESS_SECRET: "a-real-access-secret", JWT_REFRESH_SECRET: "a-real-refresh-secret" };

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
