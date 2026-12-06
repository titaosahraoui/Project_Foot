import { describe, expect, it } from "vitest";
import {
  apiEnv,
  appBuildEnv,
  appLaunchEnv,
  assertLocalServices,
  choosePort,
  credentialListed,
  credentialTarget,
  readSuiteSettings,
  suiteEnv,
} from "./config";

describe("apiEnv", () => {
  const env = apiEnv({ apiPort: 4100, databaseName: "footconnect_e2e" });

  it("runs the API in development on the test port, against the local Docker services only", () => {
    expect(env).toMatchObject({
      NODE_ENV: "development",
      API_PORT: "4100",
      DATABASE_URL: "postgresql://test:test@localhost:54329/footconnect_e2e",
      DIRECT_URL: "postgresql://test:test@localhost:54329/footconnect_e2e",
      REDIS_URL: "redis://localhost:63799",
      UPSTASH_REDIS_REST_URL: "http://localhost:8079",
      UPSTASH_REDIS_REST_TOKEN: "test-token",
    });
    expect(() => assertLocalServices(env)).not.toThrow();
  });

  it("allows the installed webview's origin", () => {
    expect(env.CORS_ORIGIN).toBe("http://tauri.localhost");
  });

  it("lifts the sign-in rate limits, which the suite would otherwise hit", () => {
    expect(Number(env.AUTH_RATE_LIMIT_PER_EMAIL)).toBeGreaterThanOrEqual(1000);
    expect(Number(env.AUTH_RATE_LIMIT_PER_IP)).toBeGreaterThanOrEqual(1000);
  });
});

describe("appBuildEnv", () => {
  it("bakes the test API into the bundle and builds into its own target folder", () => {
    expect(appBuildEnv({ apiPort: 4100, targetDir: "C:/fc/target/e2e" })).toEqual({
      VITE_API_URL: "http://localhost:4100",
      CARGO_TARGET_DIR: "C:/fc/target/e2e",
    });
  });
});

describe("appLaunchEnv", () => {
  it("opens WebView2's debug port and gives the webview its own profile", () => {
    expect(appLaunchEnv({ cdpPort: 9333, profileDir: "C:/tmp/profile" })).toEqual({
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=9333",
      WEBVIEW2_USER_DATA_FOLDER: "C:/tmp/profile",
    });
  });
});

describe("suite settings", () => {
  it("reach Playwright through the environment unchanged", () => {
    const settings = {
      appPath: "C:/fc/footconnect-dashboard.exe",
      apiUrl: "http://localhost:4100",
      cdpPort: 9333,
      profileDir: "C:/tmp/profile",
    };
    expect(readSuiteSettings(suiteEnv(settings))).toEqual(settings);
  });

  it("explain how to run the suite when the runner did not start it", () => {
    expect(() => readSuiteSettings({})).toThrow(/test:e2e/);
  });
});

describe("credentialTarget", () => {
  it("names the entry the app stores: the API host, then the service", () => {
    expect(credentialTarget("http://localhost:4100")).toBe("localhost:4100.FootConnect");
  });
});

describe("credentialListed", () => {
  const target = "localhost:4100.FootConnect";

  it("finds the entry in cmdkey's listing", () => {
    const output = [
      "",
      `Currently stored credentials for ${target}:`,
      "",
      `    Target: ${target}`,
      "    Type: Generic ",
      "    User: localhost:4100",
    ].join("\r\n");
    expect(credentialListed(output, target)).toBe(true);
  });

  it("reads an empty listing as no entry", () => {
    const output = `\r\nCurrently stored credentials for ${target}:\r\n\r\n* NONE *\r\n`;
    expect(credentialListed(output, target)).toBe(false);
  });
});

describe("assertLocalServices", () => {
  const local = {
    DATABASE_URL: "postgresql://test:test@localhost:54329/footconnect_e2e",
    DIRECT_URL: "postgresql://test:test@127.0.0.1:54329/footconnect_e2e",
    REDIS_URL: "redis://localhost:63799",
    UPSTASH_REDIS_REST_URL: "http://localhost:8079",
  };

  it("accepts services on this machine", () => {
    expect(() => assertLocalServices(local)).not.toThrow();
  });

  it("refuses the Supabase database", () => {
    expect(() =>
      assertLocalServices({
        ...local,
        DATABASE_URL: "postgresql://postgres.abc:pw@aws-1-eu-west-1.pooler.supabase.com:6543/postgres",
      }),
    ).toThrow(/DATABASE_URL.*aws-1-eu-west-1\.pooler\.supabase\.com/);
  });

  it("refuses Upstash", () => {
    expect(() =>
      assertLocalServices({ ...local, UPSTASH_REDIS_REST_URL: "https://loyal-herring-44337.upstash.io" }),
    ).toThrow(/UPSTASH_REDIS_REST_URL/);
  });

  it("refuses a host that only starts with localhost", () => {
    expect(() =>
      assertLocalServices({ ...local, REDIS_URL: "redis://localhost.attacker.example:6379" }),
    ).toThrow(/REDIS_URL/);
  });

  it("refuses a missing or unreadable URL", () => {
    expect(() => assertLocalServices({ ...local, DIRECT_URL: undefined })).toThrow(/DIRECT_URL/);
    expect(() => assertLocalServices({ ...local, DIRECT_URL: "not a url" })).toThrow(/DIRECT_URL/);
  });
});

describe("choosePort", () => {
  it("takes the first free candidate", async () => {
    const busy = new Set([4100, 4101]);
    expect(await choosePort([4100, 4101, 4102], async (port) => !busy.has(port))).toBe(4102);
  });

  it("never takes the developer's API port, whose Credential Manager entry holds their own session", async () => {
    expect(await choosePort([4000, 4100], async () => true)).toBe(4100);
  });

  it("fails when every candidate is taken", async () => {
    await expect(choosePort([4100, 4101], async () => false)).rejects.toThrow(/4100, 4101/);
  });
});
