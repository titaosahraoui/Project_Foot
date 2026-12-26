import { describe, expect, it } from "vitest";
import { lastChange, rankWords, recentForm } from "./standing";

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

describe("rankWords", () => {
  it("reads a ranked Team as its place out of the ranked Teams, in Algiers when the API names no city", () => {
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

  it("names the Team's own city", () => {
    expect(rankWords({ rank: 3, rankedTeamsCount: 7, city: "BLIDA" })).toMatchObject({
      caption: "in Blida",
      label: "Rank 3 of 7 in Blida",
    });
    expect(rankWords({ rank: 1, rankedTeamsCount: 7, city: "ORAN" })).toMatchObject({
      caption: "Top of Oran",
      label: "Rank 1 of 7, top of Oran",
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
