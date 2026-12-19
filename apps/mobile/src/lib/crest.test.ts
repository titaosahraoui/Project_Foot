import { describe, expect, it } from "vitest";
import { CREST_COLORS, crestColors, crestGradientId, teamInitials } from "./crest";

/** True when the colour is lime or close to it: a high red and green with little blue, as in #c3f400. */
function looksLime(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return g > 170 && r > 120 && b < 120;
}

describe("crestColors", () => {
  it("gives a Team the same colours every time", () => {
    expect(crestColors("team-1")).toEqual(crestColors("team-1"));
  });

  it("spreads Teams over the whole set", () => {
    const used = new Set(Array.from({ length: 200 }, (_, i) => crestColors(`team-${i}`).join()));
    expect(used.size).toBe(CREST_COLORS.length);
  });

  it("never gives a Team lime, which is kept for the one primary action", () => {
    for (const [top, bottom] of CREST_COLORS) {
      expect(looksLime(top)).toBe(false);
      expect(looksLime(bottom)).toBe(false);
    }
    for (let i = 0; i < 500; i += 1) {
      const [top, bottom] = crestColors(`id-${i}`);
      expect(looksLime(top)).toBe(false);
      expect(looksLime(bottom)).toBe(false);
    }
  });

  it("still gives a colour for an empty id", () => {
    expect(crestColors("")).toHaveLength(2);
  });
});

describe("crestGradientId", () => {
  it("differs between two crests of the same Team, so each SVG keeps its own gradient", () => {
    expect(crestGradientId("team-1", "a")).not.toBe(crestGradientId("team-1", "b"));
  });

  it("is a plain token that works inside url(#...)", () => {
    expect(crestGradientId("team 1/é", ":r1:")).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});

describe("teamInitials", () => {
  it("takes the first letters of the first two words", () => {
    expect(teamInitials("Atlas Algiers")).toBe("AA");
  });

  it("takes two letters of a one-word name", () => {
    expect(teamInitials("Hydra")).toBe("HY");
  });

  it("skips club suffixes in a longer name", () => {
    expect(teamInitials("Hussein Dey United FC")).toBe("HD");
  });

  it("keeps a short name's own words", () => {
    expect(teamInitials("Real FC")).toBe("RF");
  });

  it("copes with extra spaces and an empty name", () => {
    expect(teamInitials("  la   zone  ")).toBe("LZ");
    expect(teamInitials("")).toBe("?");
  });
});
