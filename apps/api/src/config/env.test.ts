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
  it("production with real secrets passes", () => {
    expect(envSchema.safeParse({ ...base, ...real, NODE_ENV: "production" }).success).toBe(true);
  });
  it.each(["development", "test"])("%s without secrets passes", (NODE_ENV) => {
    expect(envSchema.safeParse({ ...base, NODE_ENV }).success).toBe(true);
  });
});
