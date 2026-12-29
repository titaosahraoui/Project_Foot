import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { citySchema } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { envSchema } from "../config/env";
import { assertLocalServices } from "./local-only";
import { LOCAL_WORLD_ENV } from "./local-world";

const publishedPorts = (composeFile: string) =>
  [...readFileSync(resolve(__dirname, "../..", composeFile), "utf8").matchAll(/"(?:[\d.]+:)?(\d+):\d+"/g)].map(
    (match) => match[1],
  );

describe("the local world's settings", () => {
  it("replace every connection a .env aimed at the pilot sets", () => {
    const pilotUrl = "postgresql://u:p@aws-1-eu-west-1.pooler.supabase.com:6543/postgres";
    const dotEnv: Record<string, string> = {
      NODE_ENV: "production",
      DATABASE_URL: pilotUrl,
      DIRECT_URL: pilotUrl,
      REDIS_URL: "rediss://default:p@example.upstash.io:6379",
    };
    const env = envSchema.parse({ ...dotEnv, ...LOCAL_WORLD_ENV });

    expect(() => assertLocalServices(env)).not.toThrow();
    expect(env.DIRECT_URL).toBe(env.DATABASE_URL);
    expect(env.NODE_ENV).toBe("development");
    expect(env.RUN_WORKER_IN_PROCESS).toBe(true);
  });

  it("send the Player app and the dashboard to the local world's API, whatever their own .env says", () => {
    expect(LOCAL_WORLD_ENV.EXPO_PUBLIC_API_URL).toBe("http://localhost:4000");
    expect(LOCAL_WORLD_ENV.VITE_API_URL).toBe("http://localhost:4000");
    expect(LOCAL_WORLD_ENV.API_PORT).toBe("4000");
  });

  it("open every city, whatever its own .env says", () => {
    const dotEnv: Record<string, string> = { OPEN_CITIES: "ALGIERS" };
    const env = envSchema.parse({ ...dotEnv, ...LOCAL_WORLD_ENV });
    expect(env.OPEN_CITIES).toEqual(citySchema.options);
  });

  it("keep every push on this computer, whatever its own .env says", () => {
    const dotEnv: Record<string, string> = { EXPO_ACCESS_TOKEN: "a-real-token", PUSH_LOG_ONLY: "false" };
    const env = envSchema.parse({ ...dotEnv, ...LOCAL_WORLD_ENV });
    expect(env.PUSH_LOG_ONLY).toBe(true);
    expect(env.EXPO_ACCESS_TOKEN).toBe("");
    expect(env.PUSH_PLATFORMS).toEqual(["ios", "android"]);
  });

  it("give the Player app a stand-in for the phone's prompt, which Expo Go can't show", () => {
    expect(LOCAL_WORLD_ENV.EXPO_PUBLIC_PUSH_STAND_IN).toBe("true");
  });

  it("use the local world's containers and none of the integration tests' ports", () => {
    const local = publishedPorts("docker-compose.local.yml");
    const test = publishedPorts("docker-compose.test.yml");

    expect(local).toEqual([
      new URL(LOCAL_WORLD_ENV.DATABASE_URL).port,
      new URL(LOCAL_WORLD_ENV.REDIS_URL).port,
    ]);
    expect(test).toHaveLength(2);
    expect(local.filter((port) => test.includes(port))).toEqual([]);
  });
});
