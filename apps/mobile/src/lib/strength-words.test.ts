import { describe, expect, it } from "vitest";
import { level, levelGap, levelLabel, noOpponentsWords, strengthRangeLabel, yourLevelFrom } from "./strength-words";

describe("level", () => {
  it("is the Team's Strength when the API sends it", () => {
    expect(level({ elo: 1000, strength: 1180 })).toEqual({ value: 1180, unit: "Strength" });
  });

  it("is the Team Elo against an API that sends no Strength", () => {
    expect(level({ elo: 1010 })).toEqual({ value: 1010, unit: "Elo" });
  });

  it("rounds a Team Elo", () => {
    expect(level({ elo: 1010.6 })).toEqual({ value: 1011, unit: "Elo" });
  });
});

describe("levelGap", () => {
  it("says how far above you the other Team is", () => {
    expect(levelGap(1140, 1180)).toBe("40 above you");
  });

  it("says how far below you the other Team is", () => {
    expect(levelGap(1200, 1174.6)).toBe("25 below you");
  });

  it("reads no gap, or one that rounds to nothing, as level", () => {
    expect(levelGap(1180, 1180)).toBe("Level with you");
    expect(levelGap(1200, 1200.4)).toBe("Level with you");
  });

  it("has no gap without a number of your own", () => {
    expect(levelGap(null, 1180)).toBeNull();
  });
});

describe("levelLabel", () => {
  it("reads the number, its word and the gap as one", () => {
    expect(levelLabel({ elo: 1000, strength: 1180 }, 1140)).toBe("Strength 1180, 40 above you");
  });

  it("leaves the gap out with nothing to compare", () => {
    expect(levelLabel({ elo: 1000, strength: 1180 }, null)).toBe("Strength 1180");
  });

  it("reads Elo against an API that sends no Strength", () => {
    expect(levelLabel({ elo: 1010 }, 1000)).toBe("Elo 1010, 10 above you");
  });
});

describe("yourLevelFrom", () => {
  const team = { competitive: { rating: 1010 } };

  it("is your Strength for the window when the API sends it", () => {
    expect(yourLevelFrom(1086, team)).toBe(1086);
  });

  it("has nothing to compare for a closed window, even with an Elo", () => {
    expect(yourLevelFrom(null, team)).toBeNull();
  });

  it("is your Team Elo against an API that sends no Strength", () => {
    expect(yourLevelFrom(undefined, team)).toBe(1010);
  });

  it("is nothing without a Strength or an Elo", () => {
    expect(yourLevelFrom(undefined, {})).toBeNull();
    expect(yourLevelFrom(undefined, undefined)).toBeNull();
  });
});

describe("the Strength range", () => {
  it("reads as a distance", () => {
    expect(strengthRangeLabel(150)).toBe("Within 150");
  });

  it("names the range when no Team is in it, and what to change", () => {
    expect(noOpponentsWords(150, 1086)).toBe(
      "No Team within 150 Strength yet. Change the range, the radius or the time, or wait for more Teams to publish windows.",
    );
  });

  it("names Elo against an API that sends no Strength, which looked by Team Elo", () => {
    expect(noOpponentsWords(150, undefined)).toContain("No Team within 150 Elo yet.");
  });
});
