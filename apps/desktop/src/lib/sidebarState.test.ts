import { describe, expect, it } from "vitest";
import { readSidebarOpen, SIDEBAR_OPEN_KEY, writeSidebarOpen } from "./sidebarState";

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

describe("sidebar open state", () => {
  it("is open when nothing was stored", () => {
    expect(readSidebarOpen(memoryStorage())).toBe(true);
  });

  it("stays collapsed after the owner collapsed it, across a remount", () => {
    const storage = memoryStorage();
    writeSidebarOpen(storage, false);
    expect(readSidebarOpen(storage)).toBe(false);
    writeSidebarOpen(storage, true);
    expect(readSidebarOpen(storage)).toBe(true);
  });

  it("treats an unknown stored value as open", () => {
    expect(readSidebarOpen(memoryStorage({ [SIDEBAR_OPEN_KEY]: "maybe" }))).toBe(true);
  });

  it("is open when storage cannot be read", () => {
    const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
    expect(readSidebarOpen(broken)).toBe(true);
    expect(() => writeSidebarOpen(broken, false)).not.toThrow();
  });
});
