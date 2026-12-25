import { describe, expect, it } from "vitest";
import { assertLocalServices } from "./local-only";

const REDIS_URL = "redis://localhost:6379";

describe("assertLocalServices", () => {
  it.each(["localhost", "127.0.0.1", "[::1]"])("accepts %s", (host) => {
    expect(() =>
      assertLocalServices({ DATABASE_URL: `postgresql://u:p@${host}:5432/db`, REDIS_URL }),
    ).not.toThrow();
  });

  it.each([
    ["Supabase", "postgresql://u:p@aws-1-eu-west-1.pooler.supabase.com:6543/postgres"],
    ["another machine on the network", "postgresql://u:p@192.168.1.20:5432/db"],
    ["a name that only starts like localhost", "postgresql://u:p@localhost.example.com:5432/db"],
    ["a remote host parameter", "postgresql://u:p@localhost:5432/db?host=db.example.com"],
    ["a remote host behind a local parameter", "postgresql://u:p@db.example.com:5432/db?host=localhost"],
    ["a repeated host parameter", "postgresql://u:p@localhost/db?host=localhost&host=db.example.com"],
  ])("refuses %s", (_, DATABASE_URL) => {
    expect(() => assertLocalServices({ DATABASE_URL, REDIS_URL })).toThrow("isn't this computer");
  });

  it("refuses a remote Redis whatever its parameters say", () => {
    expect(() =>
      assertLocalServices({
        DATABASE_URL: "postgresql://u:p@localhost:5432/db",
        REDIS_URL: "rediss://default:p@example.upstash.io:6379?host=localhost",
      }),
    ).toThrow("REDIS_URL points at example.upstash.io");
  });
});
