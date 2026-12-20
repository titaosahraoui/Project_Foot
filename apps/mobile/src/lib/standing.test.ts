import { describe, expect, it } from "vitest";
import { eloGap, lastChange, rankWords, recentForm } from "./standing";

// Rating history as the API sends it: newest first. actualScore is 1, 0.5 or 0, sometimes as a string.
const history = [
  { actualScore: "1", ratingChange: 14 },
  { actualScore: 0.5, ratingChange: -1 },
  { actualScore: 0, ratingChange: -16 },
  { actualScore: 1, ratingChange: 12 },
  { actualScore: "0.5", ratingChange: 2 },
  { actualScore: 0, ratingChange: -11 },
];

describe("recentForm", () => {
  it("reads the last five results as letters, oldest first", () => {
    expect(recentForm(history).letters).toEqual(["D", "W", "L", "D", "W"]);
  });

  it("speaks the results in the same order", () => {
    expect(recentForm(history).label).toBe("Form, oldest first: draw, win, loss, draw, win");
  });

  it("has no letters before a verified match", () => {
    expect(recentForm([])).toEqual({ letters: [], label: "No form yet" });
  });
});

describe("lastChange", () => {
  it("is the newest entry's change", () => {
    expect(lastChange(history)).toBe(14);
  });

  it("is null with no history", () => {
    expect(lastChange([])).toBeNull();
  });
});

describe("eloGap", () => {
  it("points up when the other Team is rated higher", () => {
    expect(eloGap(1200, 1240)).toEqual({ gap: 40, direction: "above", words: "40 above you" });
  });

  it("points down when the other Team is rated lower", () => {
    expect(eloGap(1200, 1174.6)).toEqual({ gap: 25, direction: "below", words: "25 below you" });
  });

  it("reads a gap that rounds to nothing as level", () => {
    expect(eloGap(1200, 1200.4)).toEqual({ gap: 0, direction: "level", words: "Level with you" });
  });

  it("has no gap while your Team has no Elo", () => {
    expect(eloGap(null, 1240)).toBeNull();
  });
});

describe("rankWords", () => {
  it("reads a ranked Team as its place out of the ranked Teams", () => {
    expect(rankWords({ rank: 3, rankedTeamsCount: 7 })).toEqual({
      value: "3 of 7",
      caption: "in Algiers",
      label: "Rank 3 of 7 in Algiers",
    });
  });

  it("reads first place as the top of Algiers", () => {
    expect(rankWords({ rank: 1, rankedTeamsCount: 7 })).toEqual({
      value: "1 of 7",
      caption: "Top of Algiers",
      label: "Rank 1 of 7, top of Algiers",
    });
  });

  it("reads an Unranked Team as waiting for its first verified match", () => {
    expect(rankWords({ rank: null, rankedTeamsCount: 7 })).toEqual({
      value: "—",
      caption: "Ranked after its first verified match",
      label: "Unranked, ranked after its first verified match",
    });
  });

  it("drops the count when the API doesn't send it", () => {
    expect(rankWords({ rank: 4 }).value).toBe("No. 4");
  });
});
