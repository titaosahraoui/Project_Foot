import { DIVISIONS, nextDivision, type DivisionLevel } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import {
  cushionWords,
  divisionProgress,
  emptyStandingWords,
  ladderRungs,
  playerStanding,
  rungLabel,
  standingLabel,
  teamStanding,
  type DivisionStanding,
} from "./division-standing";

const userId = "11111111-1111-4111-8111-111111111111";
const player = (level: DivisionLevel, elo: number): DivisionStanding => ({ who: "player", level, elo });
const team = (level: DivisionLevel, elo: number): DivisionStanding => ({ who: "team", level, elo });
const placement = (ratedMatches: number): DivisionStanding => ({ who: "player", level: null, elo: null, ratedMatches });
const unranked: DivisionStanding = { who: "team", level: null, elo: null };

describe("divisionProgress", () => {
  it("gives the Elo to the next Division, and how far through this one the Elo is", () => {
    expect(divisionProgress(4, 1043)).toEqual({ words: "57 Elo to Platinum", ratio: 0.43 });
  });

  it.each<[DivisionLevel, number, string, number]>([
    [2, 800, "100 Elo to Silver", 0],
    [2, 899, "1 Elo to Silver", 0.99],
    [3, 900, "100 Elo to Gold", 0],
    [3, 999, "1 Elo to Gold", 0.99],
    [4, 1000, "100 Elo to Platinum", 0],
    [4, 1099, "1 Elo to Platinum", 0.99],
    [5, 1100, "100 Elo to Diamond", 0],
    [5, 1199, "1 Elo to Diamond", 0.99],
  ])("at a limit of Division %i, %i Elo is %s", (level, elo, words, ratio) => {
    expect(divisionProgress(level, elo)).toEqual({ words, ratio });
  });

  it("empties the bar inside the cushion, and counts the distance from the real Elo", () => {
    expect(divisionProgress(4, 981)).toEqual({ words: "119 Elo to Platinum", ratio: 0 });
  });

  it("measures Iron, which has no lower limit, over its last 100 Elo", () => {
    expect(divisionProgress(1, 764)).toEqual({ words: "36 Elo to Bronze", ratio: 0.64 });
    expect(divisionProgress(1, 799)).toEqual({ words: "1 Elo to Bronze", ratio: 0.99 });
    expect(divisionProgress(1, 640)).toEqual({ words: "160 Elo to Bronze", ratio: 0 });
  });

  it("has no bar in Diamond, even inside its cushion", () => {
    expect(divisionProgress(6, 1200)).toEqual({ words: "The top Division", ratio: null });
    expect(divisionProgress(6, 1181)).toEqual({ words: "The top Division", ratio: null });
  });
});

describe("cushionWords", () => {
  it("says how low the Player or the Team can fall and keep the Division", () => {
    expect(cushionWords(player(4, 1043))).toBe("You keep Gold down to 975 Elo");
    expect(cushionWords(team(4, 1043))).toBe("The Team keeps Gold down to 975 Elo");
    expect(cushionWords(player(6, 1236))).toBe("You keep Diamond down to 1175 Elo");
  });

  it("names the last Elo that really keeps each Division", () => {
    for (const { level } of DIVISIONS.slice(1)) {
      const floor = Number(cushionWords(player(level, 1500))!.match(/\d+/)![0]);
      expect(nextDivision(level, floor)).toBe(level);
      expect(nextDivision(level, floor - 1)).toBeLessThan(level);
    }
  });

  it("says nothing in Iron, in Placement or while Unranked", () => {
    expect(cushionWords(player(1, 764))).toBeNull();
    expect(cushionWords(placement(2))).toBeNull();
    expect(cushionWords(unranked)).toBeNull();
  });
});

describe("ladderRungs", () => {
  it("lists the six Divisions with their Elo, Diamond first, and how far the higher ones are", () => {
    expect(ladderRungs(player(4, 1043))).toEqual([
      { level: 6, range: "1200 Elo and up", yours: false, gap: 157 },
      { level: 5, range: "1100 to 1199 Elo", yours: false, gap: 57 },
      { level: 4, range: "1000 to 1099 Elo", yours: true, gap: null },
      { level: 3, range: "900 to 999 Elo", yours: false, gap: null },
      { level: 2, range: "800 to 899 Elo", yours: false, gap: null },
      { level: 1, range: "Below 800 Elo", yours: false, gap: null },
    ]);
  });

  it("marks the Division held inside the cushion, not the one the Elo falls in", () => {
    const rungs = ladderRungs(team(4, 981));
    expect(rungs.filter((r) => r.yours).map((r) => r.level)).toEqual([4]);
    expect(rungs.map((r) => r.gap)).toEqual([219, 119, null, null, null, null]);
  });

  it.each([
    ["Placement", placement(2)],
    ["an Unranked Team", unranked],
  ])("marks no row and gives no distance for %s", (_, standing) => {
    const rungs = ladderRungs(standing);
    expect(rungs).toHaveLength(6);
    expect(rungs.every((r) => !r.yours && r.gap === null)).toBe(true);
  });
});

describe("rungLabel", () => {
  it("reads a row as one item", () => {
    const standing = player(4, 1043);
    const [diamond, , gold, silver] = ladderRungs(standing);
    expect(rungLabel(diamond!, standing)).toBe("Diamond Division, 1200 Elo and up, 157 Elo away");
    expect(rungLabel(gold!, standing)).toBe("Gold Division, 1000 to 1099 Elo, yours, 1043 Elo, 57 Elo to Platinum");
    expect(rungLabel(silver!, standing)).toBe("Silver Division, 900 to 999 Elo");
  });

  it("says whose Division it is on the Team's ladder", () => {
    const standing = team(6, 1236);
    expect(rungLabel(ladderRungs(standing)[0]!, standing)).toBe(
      "Diamond Division, 1200 Elo and up, your Team's, 1236 Elo, The top Division",
    );
  });
});

describe("emptyStandingWords", () => {
  it("counts Placement in pips and matches", () => {
    expect(emptyStandingWords(placement(2))).toEqual({
      title: "Placement 2/4",
      line: "2 more matches to your first Division",
      pips: 2,
    });
    expect(emptyStandingWords(placement(0))).toMatchObject({ title: "Placement 0/4", line: "4 more matches to your first Division" });
    expect(emptyStandingWords(placement(3))).toMatchObject({ title: "Placement 3/4", line: "1 more match to your first Division" });
  });

  it("says what an Unranked Team needs, with no pips", () => {
    expect(emptyStandingWords(unranked)).toEqual({
      title: "Unranked",
      line: "First Division after one verified match",
      pips: null,
    });
  });

  it("is null with a Division", () => {
    expect(emptyStandingWords(player(4, 1043))).toBeNull();
  });
});

describe("standingLabel", () => {
  it("reads the Elo, the Division and the way to the next as one item", () => {
    expect(standingLabel(player(4, 1043))).toBe("Player Elo 1043, Gold Division. 57 Elo to Platinum");
    expect(standingLabel(team(6, 1236))).toBe("Team Elo 1236, Diamond Division. The top Division");
  });

  it("reads Placement and Unranked, without a number that is hidden or not real", () => {
    expect(standingLabel(placement(2))).toBe("Player Elo. Placement, 2 of 4 matches. 2 more matches to your first Division");
    expect(standingLabel(unranked)).toBe("Team Elo. Unranked. First Division after one verified match");
  });
});

describe("playerStanding", () => {
  it("is the Elo and Division, or Placement", () => {
    expect(playerStanding({ userId, elo: 1043, division: 4, ratedMatches: 9 })).toEqual({ who: "player", elo: 1043, level: 4 });
    expect(playerStanding({ userId, elo: null, division: null, ratedMatches: 2 })).toEqual(placement(2));
  });

  it("takes the Division from the Elo when the API leaves it out", () => {
    expect(playerStanding({ userId, elo: 1043, division: null, ratedMatches: 9 })).toEqual(player(4, 1043));
  });
});

describe("teamStanding", () => {
  it("keeps the Division the API sends, also inside the cushion", () => {
    expect(teamStanding({ rating: 981, division: 4, matchesPlayed: 9 })).toEqual(team(4, 981));
  });

  it("is Unranked before the first verified match, whatever the starting Elo", () => {
    expect(teamStanding({ rating: 1000, division: null, matchesPlayed: 0 })).toEqual(unranked);
    expect(teamStanding(null)).toEqual(unranked);
  });

  it("never calls a rated Team Unranked: without a Division from the API, its Elo gives one", () => {
    expect(teamStanding({ rating: 1043, matchesPlayed: 9 })).toEqual(team(4, 1043));
  });
});
