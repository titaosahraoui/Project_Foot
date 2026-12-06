import { describe, expect, it } from "vitest";
import { isReleaseBuild, resolveApiUrl } from "./apiUrl";

describe("resolveApiUrl", () => {
  it("uses VITE_API_URL when it is set", () => {
    expect(resolveApiUrl({ value: "https://api.footconnect.dz", production: true })).toBe(
      "https://api.footconnect.dz",
    );
  });

  it("drops a trailing slash so paths join cleanly", () => {
    expect(resolveApiUrl({ value: "http://localhost:4000/", production: false })).toBe(
      "http://localhost:4000",
    );
  });

  it("falls back to the local API in development", () => {
    expect(resolveApiUrl({ value: undefined, production: false })).toBe("http://localhost:4000");
    expect(resolveApiUrl({ value: "  ", production: false })).toBe("http://localhost:4000");
  });

  it("refuses a production build without an API URL", () => {
    expect(() => resolveApiUrl({ value: undefined, production: true })).toThrow(/VITE_API_URL/);
    expect(() => resolveApiUrl({ value: "", production: true })).toThrow(/VITE_API_URL/);
  });

  it("refuses a value that is not an http(s) URL", () => {
    expect(() => resolveApiUrl({ value: "localhost:4000", production: false })).toThrow(
      /VITE_API_URL/,
    );
  });
});

describe("isReleaseBuild", () => {
  it("is a release when the Tauri CLI builds the installer", () => {
    expect(isReleaseBuild({ command: "build", env: { TAURI_ENV_PLATFORM: "windows" } })).toBe(true);
  });

  it("is not a release for `tauri build --debug`", () => {
    expect(
      isReleaseBuild({ command: "build", env: { TAURI_ENV_PLATFORM: "windows", TAURI_ENV_DEBUG: "true" } }),
    ).toBe(false);
  });

  it("is not a release for a plain `vite build` (Turbo, the client gate, CI)", () => {
    expect(isReleaseBuild({ command: "build", env: {} })).toBe(false);
  });

  it("is not a release for the dev server", () => {
    expect(isReleaseBuild({ command: "serve", env: { TAURI_ENV_PLATFORM: "windows" } })).toBe(false);
  });
});
