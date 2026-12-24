import { describe, expect, it } from "vitest";
import { strength } from "./strength";

describe("strength", () => {
  it("averages the best Players for the Format's places", () => {
    const roster = [800, 1300, 1000, 1200, 900, 1100];
    expect(strength(roster, 5)).toBe(1100);
  });

  it("counts a missing place as a new Player's 1000", () => {
    expect(strength([1300], 5)).toBe(1060);
    // (1200 + 900 + 5 × 1000) / 7 = 1014.3
    expect(strength([1200, 900], 7)).toBe(1014);
    expect(strength([], 5)).toBe(1000);
  });

  it("keeps a weak Player's place rather than replacing it with 1000", () => {
    expect(strength([800, 800, 800, 800, 800], 5)).toBe(800);
  });

  it("depends on the Format", () => {
    const roster = [1200, 1200, 1200, 1200, 1200, 1000, 1000];
    expect(strength(roster, 5)).toBe(1200);
    // (5 × 1200 + 2 × 1000) / 7 = 1142.9
    expect(strength(roster, 7)).toBe(1143);
    // (5 × 1200 + 6 × 1000) / 11 = 1090.9
    expect(strength(roster, 11)).toBe(1091);
  });

  it("doesn't reorder the roster it is given", () => {
    const roster = [900, 1200, 1000];
    strength(roster, 5);
    expect(roster).toEqual([900, 1200, 1000]);
  });
});
