import { describe, expect, it } from "vitest";
import { appearancesWords, lineupProgress } from "./lineup-words";

describe("appearancesWords", () => {
  it("says a Player with no appearances has no matches yet", () => {
    expect(appearancesWords(0)).toBe("No matches yet");
    expect(appearancesWords(undefined)).toBe("No matches yet");
    expect(appearancesWords(1)).toBe("1 match");
    expect(appearancesWords(12)).toBe("12 matches");
  });
});

describe("lineupProgress", () => {
  it("says when the Team is too small for the format", () => {
    expect(lineupProgress({ filled: 0, needed: 7, hasGoalkeeper: false, rosterSize: 5 })).toEqual({
      ready: false,
      text: "The Team has 5 Players. This format needs 7.",
    });
  });

  it("counts the positions still to choose", () => {
    expect(lineupProgress({ filled: 3, needed: 5, hasGoalkeeper: true, rosterSize: 6 })).toEqual({
      ready: false,
      text: "3 of 5 positions chosen.",
    });
  });

  it("asks for a goalkeeper before the lineup is ready", () => {
    expect(lineupProgress({ filled: 5, needed: 5, hasGoalkeeper: false, rosterSize: 6 }).text).toBe("Choose a goalkeeper.");
    expect(lineupProgress({ filled: 5, needed: 5, hasGoalkeeper: true, rosterSize: 6 })).toEqual({
      ready: true,
      text: "All 5 positions chosen.",
    });
  });
});
