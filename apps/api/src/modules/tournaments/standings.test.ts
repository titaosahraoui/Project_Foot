import { describe, expect, it } from "vitest";
import { groupTable, type MatchState } from "./standings";

/** A group match between places of group A, whose Teams are named after them: "A1" is the Team "a1". */
function groupMatch(home: string, away: string, score: [number, number] | null, walkover = false): MatchState {
  return {
    number: 1,
    stage: "GROUP",
    group: home[0]!,
    home,
    away,
    homeTeamId: home.toLowerCase(),
    awayTeamId: away.toLowerCase(),
    startAt: new Date("2027-02-08T20:00:00Z"),
    homeScore: score?.[0] ?? null,
    awayScore: score?.[1] ?? null,
    homeShootout: null,
    awayShootout: null,
    walkover,
  };
}

/** The six matches of a full group: 1v2, 3v4, 1v3, 2v4, 1v4, 2v3. */
const PAIRS = [["A1", "A2"], ["A3", "A4"], ["A1", "A3"], ["A2", "A4"], ["A1", "A4"], ["A2", "A3"]] as const;
const group = (...scores: ([number, number] | null)[]) =>
  PAIRS.map(([home, away], i) => groupMatch(home, away, scores[i] ?? null));
const order = (matches: MatchState[], seed = "seed") => groupTable(matches, seed).map((row) => row.teamId);

describe("groupTable", () => {
  it("gives 3 points for a win and 1 for a draw", () => {
    const table = groupTable(group([2, 0], [1, 1], [3, 1], [0, 1], [2, 2], [4, 0]), "seed");
    expect(table).toEqual([
      { teamId: "a1", played: 3, won: 2, drawn: 1, lost: 0, goalsFor: 7, goalsAgainst: 3, points: 7, byLot: false },
      { teamId: "a4", played: 3, won: 1, drawn: 2, lost: 0, goalsFor: 4, goalsAgainst: 3, points: 5, byLot: false },
      { teamId: "a2", played: 3, won: 1, drawn: 0, lost: 2, goalsFor: 4, goalsAgainst: 3, points: 3, byLot: false },
      { teamId: "a3", played: 3, won: 0, drawn: 1, lost: 2, goalsFor: 2, goalsAgainst: 8, points: 1, byLot: false },
    ]);
  });

  it("puts goal difference first between equal points, before the match between them", () => {
    // a1 and a2 both have 6. a2 won their match, a1 has +4 against +2.
    expect(order(group([0, 1], [0, 0], [4, 0], [0, 1], [1, 0], [2, 0]))).toEqual(["a1", "a2", "a4", "a3"]);
  });

  it("then goals scored, before the match between them", () => {
    // a1 and a2 both have 6 and +2. a2 won their match, a1 scored 5 against 3.
    expect(order(group([0, 1], [0, 0], [3, 2], [0, 1], [2, 0], [2, 0]))).toEqual(["a1", "a2", "a4", "a3"]);
  });

  it("then the match between the Teams", () => {
    // a1 and a2 both have 6, +2 and 3 goals scored. a2 won their match.
    expect(order(group([0, 1], [0, 0], [2, 0], [0, 1], [1, 0], [2, 0]))).toEqual(["a2", "a1", "a4", "a3"]);
  });

  it("then lots, the same ones for the same seed, and says so", () => {
    // Everyone drew everything 1-1.
    const level = group([1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1]);
    const table = groupTable(level, "seed");
    expect(table.map((row) => row.byLot)).toEqual([true, true, true, true]);
    expect(order(level)).toEqual(order([...level].reverse()));
    const winners = new Set(Array.from({ length: 60 }, (_, i) => order(level, `seed ${i}`)[0]));
    expect([...winners].sort()).toEqual(["a1", "a2", "a3", "a4"]);
  });

  it("draws lots between three Teams that beat each other in a circle, and not for the fourth", () => {
    // a1 beat a2, a2 beat a3, a3 beat a1, all 1-0, and each beat a4 2-0.
    const table = groupTable(group([1, 0], [2, 0], [0, 1], [2, 0], [2, 0], [1, 0]), "seed");
    expect(table.map((row) => row.byLot)).toEqual([true, true, true, false]);
    expect(table[3]!.teamId).toBe("a4");
  });

  it("keeps equal Teams in the order of their places until the group is over, so nobody knows the lots early", () => {
    for (const seed of ["one", "two", "three", "four"]) {
      const table = groupTable(group([1, 1], [1, 1]), seed);
      expect(table.map((row) => [row.teamId, row.played, row.byLot])).toEqual([
        ["a1", 1, false],
        ["a2", 1, false],
        ["a3", 1, false],
        ["a4", 1, false],
      ]);
    }
  });

  it("counts a Walkover as 3-0, and both Teams as losing 0-3 when neither came", () => {
    const table = groupTable(
      [groupMatch("A1", "A2", [3, 0], true), groupMatch("A1", "A3", [1, 0]), groupMatch("A2", "A3", [0, 0], true)],
      "seed",
    );
    expect(table).toEqual([
      { teamId: "a1", played: 2, won: 2, drawn: 0, lost: 0, goalsFor: 4, goalsAgainst: 0, points: 6, byLot: false },
      { teamId: "a3", played: 2, won: 0, drawn: 0, lost: 2, goalsFor: 0, goalsAgainst: 4, points: 0, byLot: false },
      { teamId: "a2", played: 2, won: 0, drawn: 0, lost: 2, goalsFor: 0, goalsAgainst: 6, points: 0, byLot: false },
    ]);
  });
});
