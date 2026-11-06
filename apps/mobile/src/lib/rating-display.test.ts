import { describe, expect, it } from "vitest";
import { getRatingDisplay } from "./rating-display";

describe("getRatingDisplay", () => {
  it("shows Unranked for a team with no verified matches, even if the API sends a base rating", () => {
    const r = getRatingDisplay({ rating: 1000, matchesPlayed: 0 });
    expect(r).toEqual({ isRated: false, value: null, label: "Unranked", gain: null });
  });

  it("shows Unranked when there is no competitive data at all", () => {
    expect(getRatingDisplay(null).label).toBe("Unranked");
    expect(getRatingDisplay(undefined).value).toBeNull();
  });

  it("shows the real rounded rating once the team has played a verified match", () => {
    const r = getRatingDisplay({ rating: 1315.6, matchesPlayed: 3 });
    expect(r.isRated).toBe(true);
    expect(r.value).toBe(1316);
    expect(r.label).toBe("1316");
  });

  it("shows no gain when there is no real rating change", () => {
    expect(getRatingDisplay({ rating: 1200, matchesPlayed: 2 }).gain).toBeNull();
    expect(getRatingDisplay({ rating: 1200, matchesPlayed: 2 }, null).gain).toBeNull();
  });

  it("formats a real positive and negative change with an explicit sign", () => {
    expect(getRatingDisplay({ rating: 1316, matchesPlayed: 2 }, 24).gain).toBe("+24");
    expect(getRatingDisplay({ rating: 1290, matchesPlayed: 2 }, -18).gain).toBe("-18");
  });

  it("treats a zero change as a real change of 0, not a gain", () => {
    expect(getRatingDisplay({ rating: 1200, matchesPlayed: 2 }, 0).gain).toBe("0");
  });

  it("never shows a gain for an unranked team", () => {
    expect(getRatingDisplay({ rating: 1000, matchesPlayed: 0 }, 24).gain).toBeNull();
  });
});
