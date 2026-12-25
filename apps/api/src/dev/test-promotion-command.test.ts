import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { LOCAL_WORLD_ENV } from "./local-world";

// Runs the real command. The remote hosts are under .invalid, which never resolves.
const apiDir = resolve(__dirname, "../..");

function run(env: Record<string, string>, ...args: string[]) {
  const result = spawnSync(process.execPath, [require.resolve("tsx/cli"), "scripts/test-promotion.ts", ...args], {
    cwd: apiDir,
    encoding: "utf8",
    env: { ...process.env, ...LOCAL_WORLD_ENV, ...env },
  });
  return { status: result.status, output: result.stdout + result.stderr };
}

describe("test-promotion", () => {
  it.each([
    ["DATABASE_URL", "postgresql://u:s3cret@db.pilot.invalid:5432/postgres", "db.pilot.invalid"],
    ["REDIS_URL", "rediss://default:s3cret@redis.pilot.invalid:6379", "redis.pilot.invalid"],
  ])("refuses a remote %s before connecting", (name, url, host) => {
    const { status, output } = run({ [name]: url }, "--player", "player.a2", "--case", "up");

    expect(status).toBe(1);
    expect(output).toContain(`${name} points at ${host}, which isn't this computer. Nothing was changed`);
    expect(output).not.toContain("Can't reach database server");
    expect(output).not.toContain("s3cret");
  }, 60_000);

  it("lists the cases when it doesn't know the one asked for", () => {
    const { status, output } = run({}, "--player", "player.a2", "--case", "toString");

    expect(status).toBe(1);
    for (const name of ["up", "up-two", "first", "diamond", "drop", "up-and-down"]) {
      expect(output).toContain(`  ${name} `);
    }
  }, 60_000);
});
