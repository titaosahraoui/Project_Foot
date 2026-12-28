import type { AuthUser, UserRole } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { closingHides, isFirstHide, readKeepRunning, writeKeepRunning } from "./keepRunning";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

const withRole = (role: UserRole) => ({ roles: [role] }) as AuthUser;

describe("closingHides", () => {
  it("hides the window for a signed-in Pitch Owner", () => {
    expect(closingHides(withRole("PITCH_OWNER"), true)).toBe(true);
  });

  it("quits for a Pitch Owner who turned the setting off", () => {
    expect(closingHides(withRole("PITCH_OWNER"), false)).toBe(false);
  });

  it("quits for an Admin and when signed out", () => {
    expect(closingHides(withRole("ADMIN"), true)).toBe(false);
    expect(closingHides(null, true)).toBe(false);
  });
});

describe("the keep running setting", () => {
  it("is on until it is turned off", () => {
    const storage = memoryStorage();
    expect(readKeepRunning(storage)).toBe(true);
    writeKeepRunning(storage, false);
    expect(readKeepRunning(storage)).toBe(false);
    writeKeepRunning(storage, true);
    expect(readKeepRunning(storage)).toBe(true);
  });
});

describe("isFirstHide", () => {
  it("is true only once", () => {
    const storage = memoryStorage();
    expect(isFirstHide(storage)).toBe(true);
    expect(isFirstHide(storage)).toBe(false);
  });
});
