import { describe, expect, it } from "vitest";
import { matchChangeWords, playerEloWords } from "./player-elo-words";

const userId = "11111111-1111-4111-8111-111111111111";

describe("playerEloWords", () => {
  it("counts the matches while a Player is in Placement, with no number", () => {
    expect(playerEloWords({ userId, elo: null, division: null, ratedMatches: 2 })).toEqual({
      value: null,
      caption: "Placement 2 of 4",
      label: "Placement, 2 of 4 matches",
    });
  });

  it("gives the Elo and the Division once a Player is placed", () => {
    expect(playerEloWords({ userId, elo: 1040, division: 4, ratedMatches: 9 })).toEqual({
      value: "1040",
      caption: "Platinum",
      label: "Elo 1040, Platinum",
    });
  });

  it("says nothing when the API doesn't send a rating", () => {
    expect(playerEloWords(undefined)).toEqual({ value: null, caption: "", label: "" });
  });
});

describe("matchChangeWords", () => {
  it("counts a Placement match without a number", () => {
    expect(matchChangeWords({ matchNumber: 3, change: null, after: null })).toBe("Placement 3 of 4");
  });

  it("gives the first Elo, not the change, once Placement is done", () => {
    expect(matchChangeWords({ matchNumber: 4, change: null, after: 1040 })).toBe("Placement done, Elo 1040");
  });

  it.each([
    [14, "You +14"],
    [-9, "You −9"],
    [0, "You ±0"],
  ])("gives a change of %i with its sign", (change, words) => {
    expect(matchChangeWords({ matchNumber: 9, change, after: 1040 })).toBe(words);
  });

  it("says nothing when the viewer wasn't rated, or the API doesn't say", () => {
    expect(matchChangeWords(null)).toBeNull();
    expect(matchChangeWords(undefined)).toBeNull();
  });
});
