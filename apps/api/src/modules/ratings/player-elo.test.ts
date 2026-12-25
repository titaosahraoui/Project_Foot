import type { DivisionLevel } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import {
  calculatePlayerChanges,
  ratedSides,
  rateMatch,
  startingTeamElo,
  type PlayerRecord,
  type RatedPlayer,
} from "./player-elo";

/** Players with these Elos. Four rated matches means Placement is over. */
const lineup = (
  name: string,
  elos: number[],
  ratedMatches = 4,
): RatedPlayer[] =>
  elos.map((elo, index) => ({ userId: `${name}${index + 1}`, elo, ratedMatches }));

/** Five placed Players on the same Elo. */
const side = (name: string, elo: number, ratedMatches = 4) =>
  lineup(name, [elo, elo, elo, elo, elo], ratedMatches);

const play = (
  home: RatedPlayer[],
  away: RatedPlayer[],
  [homeScore, awayScore]: [number, number],
  teamElo: { home?: number; away?: number } = {},
) => {
  const result = calculatePlayerChanges({
    home,
    away,
    homeTeamElo: teamElo.home ?? 1000,
    awayTeamElo: teamElo.away ?? 1000,
    homeScore,
    awayScore,
  });
  return {
    ...result,
    homeChanges: result.home.map((player) => player.change),
    awayChanges: result.away.map((player) => player.change),
  };
};

const five = (change: number) => [change, change, change, change, change];

describe("calculatePlayerChanges", () => {
  it.each<[string, number, number, [number, number], number]>([
    ["a win against a level Lineup", 1000, 1000, [1, 0], 16],
    ["a win against a Lineup 100 stronger", 1000, 1100, [1, 0], 20],
    ["a win against a Lineup 100 weaker", 1000, 900, [1, 0], 12],
    ["a draw against a Lineup 100 stronger", 1000, 1100, [1, 1], 4],
    ["a draw against a level Lineup", 1000, 1000, [0, 0], 0],
    ["a loss to a level Lineup", 1000, 1000, [2, 5], -16],
  ])("%s", (_name, homeElo, awayElo, score, change) => {
    const result = play(side("h", homeElo), side("a", awayElo), score);
    expect(result.homeChanges).toEqual(five(change));
    // `0 - change` rather than `-change`: a draw between equals is 0, never -0.
    expect(result.awayChanges).toEqual(five(0 - change));
  });

  it("records what each Player's change was worked out from", () => {
    const { home, away } = play(side("h", 1000), side("a", 1000, 9), [1, 0]);
    expect(home[0]).toEqual({
      userId: "h1",
      before: 1000,
      expected: 0.5,
      actual: 1,
      kFactor: 32,
      change: 16,
      after: 1016,
      matchNumber: 5,
    });
    expect(away[0]).toEqual({
      userId: "a1",
      before: 1000,
      expected: 0.5,
      actual: 0,
      kFactor: 32,
      change: -16,
      after: 984,
      matchNumber: 10,
    });
  });

  it("counts double during Placement, up to and including the fourth rated match", () => {
    const [fourth, ...teammates] = side("h", 1000);
    const { home, away } = play(
      [{ ...fourth!, ratedMatches: 3 }, ...teammates],
      side("a", 1000, 0),
      [1, 0],
    );
    expect(home[0]).toMatchObject({ change: 32, kFactor: 64, matchNumber: 4 });
    expect(home[1]).toMatchObject({ change: 16, kFactor: 32, matchNumber: 5 });
    expect(away[0]).toMatchObject({ change: -32, kFactor: 64, matchNumber: 1 });
  });

  it("uses the average of a mixed Lineup, so teammates get the same change", () => {
    const { homeChanges, awayChanges, home } = play(
      lineup("h", [800, 900, 1000, 1100, 1200]),
      side("a", 1000),
      [1, 0],
    );
    expect(homeChanges).toEqual(five(16));
    expect(awayChanges).toEqual(five(-16));
    expect(home.map((player) => player.after)).toEqual([
      816, 916, 1016, 1116, 1216,
    ]);
  });

  it("doesn't round the average", () => {
    // The average is 1004.4. Rounded to 1004 first, the expected score would be 0.505756.
    const { home } = play(
      lineup("h", [1000, 1000, 1000, 1000, 1022]),
      side("a", 1000),
      [1, 0],
    );
    expect(home[0]!.expected).toBeCloseTo(0.506332, 6);
  });

  it("uses the opposing Team's Elo when it kept no Lineup", () => {
    const result = play(side("h", 1000), [], [1, 0], { away: 1100 });
    expect(result.homeChanges).toEqual(five(20));
    expect(result.away).toEqual([]);
  });

  it("rates nobody on a Team that kept no Lineup, but still rates its opponents", () => {
    const result = play([], side("a", 1000), [1, 0], { home: 1100 });
    expect(result.home).toEqual([]);
    expect(result.awayChanges).toEqual(five(-12));
  });

  it("rates nobody when neither Team kept a Lineup", () => {
    const result = play([], [], [3, 0]);
    expect(result.home).toEqual([]);
    expect(result.away).toEqual([]);
  });

  it("mirrors both sides at every gap and score", () => {
    for (let gap = 0; gap <= 400; gap += 7) {
      for (const score of [[1, 0], [1, 1], [0, 1]] as [number, number][]) {
        const { homeChanges, awayChanges } = play(
          side("h", 1000),
          side("a", 1000 + gap),
          score,
        );
        expect(homeChanges).toEqual(awayChanges.map((change) => 0 - change));
      }
    }
  });

  it("never takes a Player below 0", () => {
    const { home } = play(side("h", 5), side("a", 5), [0, 1]);
    expect(home[0]).toMatchObject({ before: 5, change: -16, after: 0 });
  });
});

describe("ratedSides", () => {
  it("leaves a Player named in both Lineups out of both", () => {
    const home = side("h", 1000);
    const away = [...side("a", 1000), { ...home[1]!, elo: 1000 }];
    const rated = ratedSides(home, away);
    expect(rated.home.map((p) => p.userId)).toEqual(["h1", "h3", "h4", "h5"]);
    expect(rated.away.map((p) => p.userId)).toEqual([
      "a1", "a2", "a3", "a4", "a5",
    ]);
  });

  it("leaves Lineups with nobody in common as they are", () => {
    const home = side("h", 1000);
    const away = side("a", 1100);
    expect(ratedSides(home, away)).toEqual({ home, away });
  });

  it("leaves nobody to rate when both Lineups are the same Players", () => {
    const home = side("h", 1000);
    expect(ratedSides(home, home)).toEqual({ home: [], away: [] });
  });
});

describe("startingTeamElo", () => {
  it("is the rounded average of the Lineup", () => {
    // The average is 1250.6.
    expect(startingTeamElo(lineup("h", [1250, 1250, 1251, 1251, 1251]))).toBe(
      1251,
    );
  });

  it("is 1000 with no Lineup", () => {
    expect(startingTeamElo([])).toBe(1000);
  });
});

describe("rateMatch", () => {
  const ids = (prefix: string, count = 5) => Array.from({ length: count }, (_, i) => `${prefix}${i}`);
  const records = (userIds: string[], elo: number, ratedMatches = 4, division: DivisionLevel | null = null) =>
    userIds.map((userId): [string, PlayerRecord] => [userId, { userId, elo, ratedMatches, division }]);
  const home = ids("home");
  const away = ids("away");
  const match = {
    players: new Map([...records(home, 1000, 4, 4), ...records(away, 1000, 4, 4)]),
    homePlayerIds: home,
    awayPlayerIds: away,
    homeTeamElo: 1000 as number | null,
    awayTeamElo: 1000 as number | null,
    homeScore: 1,
    awayScore: 0,
  };

  it("starts a Team's first result from its Lineup's average", () => {
    const rated = rateMatch({
      ...match,
      players: new Map([...records(home.slice(0, 2), 1250), ...records(home.slice(2), 1251), ...records(away, 1000)]),
      homeTeamElo: null,
    });
    expect(rated).toMatchObject({ homeTeamElo: 1251, awayTeamElo: 1000 });
  });

  it("starts a Team with no Lineup at 1000, which stands in for its average", () => {
    const rated = rateMatch({
      ...match,
      players: new Map(records(home, 900)),
      awayPlayerIds: [],
      awayTeamElo: null,
    });
    expect(rated.awayTeamElo).toBe(1000);
    expect(rated.away).toEqual([]);
    expect(rated.home.map((p) => p.change)).toEqual([20, 20, 20, 20, 20]);
  });

  it("leaves a Player named in both Lineups out of the ratings and the starting Elo", () => {
    const rated = rateMatch({
      ...match,
      players: new Map([...records(home, 1100), ...records(away, 1000), ...records(["both"], 2000)]),
      homePlayerIds: [...home, "both"],
      awayPlayerIds: [...away, "both"],
      homeTeamElo: null,
      awayTeamElo: null,
    });
    expect(rated).toMatchObject({ homeTeamElo: 1100, awayTeamElo: 1000 });
    expect([...rated.home, ...rated.away].map((p) => p.userId)).toEqual([...home, ...away]);
  });

  it("counts a Player it has no record of as new", () => {
    const rated = rateMatch({ ...match, players: new Map() });
    expect(rated.home[0]).toMatchObject({ before: 1000, change: 32, matchNumber: 1, divisionBefore: null, divisionAfter: null });
  });

  it.each([
    [2, 1032, null], // the third rated match
    [3, 1032, 4], // the fourth
  ])("after %i rated matches, a win at 1000 leads to %i and Division %s", (ratedMatches, after, division) => {
    const rated = rateMatch({
      ...match,
      players: new Map([...records(home, 1000, ratedMatches), ...records(away, 1000)]),
    });
    expect(rated.home[0]).toMatchObject({ after, divisionAfter: division });
  });

  it("keeps a Division within the cushion", () => {
    expect(rateMatch(match).away[0]).toMatchObject({ after: 984, divisionBefore: 4, divisionAfter: 4 });
  });
});
