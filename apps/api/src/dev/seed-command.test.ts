import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Runs the real command. The remote hosts are under .invalid, which never resolves, so a
// connection attempt would show up as a connection error instead of the refusal.
const apiDir = resolve(__dirname, "../..");
const LOCAL_DATABASE = "postgresql://u:s3cret@127.0.0.1:1/db";
const REMOTE_DATABASE = "postgresql://u:s3cret@db.pilot.invalid:5432/postgres";
const LOCAL_REDIS = "redis://127.0.0.1:1";
const REMOTE_REDIS = "rediss://default:s3cret@redis.pilot.invalid:6379";

function runSeed(urls: { database: string; redis: string }, ...args: string[]) {
  const result = spawnSync(
    process.execPath,
    [require.resolve("tsx/cli"), "prisma/seed.ts", ...args],
    {
      cwd: apiDir,
      encoding: "utf8",
      env: {
        ...process.env,
        NODE_ENV: "development",
        DATABASE_URL: urls.database,
        DIRECT_URL: urls.database,
        REDIS_URL: urls.redis,
      },
    },
  );
  return { status: result.status, output: result.stdout + result.stderr };
}

describe("prisma:seed against services that aren't local", () => {
  it.each([["--confirm"], []])("refuses a remote database before connecting (%s)", (...args) => {
    const { status, output } = runSeed({ database: REMOTE_DATABASE, redis: LOCAL_REDIS }, ...args);

    expect(status).toBe(1);
    expect(output).toContain("DATABASE_URL points at db.pilot.invalid, which isn't this computer");
    expect(output).toContain("Nothing was changed");
    expect(output).not.toContain("Can't reach database server");
    expect(output).not.toContain("s3cret");
  }, 60_000);

  it("refuses a remote Redis, whose lifecycle queue it would empty", () => {
    const { status, output } = runSeed({ database: LOCAL_DATABASE, redis: REMOTE_REDIS }, "--confirm");

    expect(status).toBe(1);
    expect(output).toContain("REDIS_URL points at redis.pilot.invalid, which isn't this computer");
    expect(output).not.toContain("Can't reach database server");
  }, 60_000);

  it("lets a local database and Redis through", () => {
    const { output } = runSeed({ database: LOCAL_DATABASE, redis: LOCAL_REDIS });

    expect(output).toContain("Can't reach database server");
    expect(output).not.toContain("isn't this computer");
  }, 60_000);
});
