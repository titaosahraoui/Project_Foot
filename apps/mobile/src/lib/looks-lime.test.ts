import { describe, expect, it } from "vitest";
import { looksLime } from "./looks-lime";

describe("looksLime", () => {
  it.each(["#c3f400", "#abd600", "#d4ff3a", "#f0f000"])("catches %s", (hex) => {
    expect(looksLime(hex)).toBe(true);
  });

  it.each(["#ffd45c", "#e6a520", "#3ecb93", "#a5eef0", "#ffffff"])("lets %s through", (hex) => {
    expect(looksLime(hex)).toBe(false);
  });
});
