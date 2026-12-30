import { describe, expect, it } from "vitest";
import type { TournamentPlaces } from "@footconnect/shared";
import { findNewPairings, winnerOf } from "./knockout";
import type { MatchState } from "./standings";
import { matchesFor } from "./tournament-matches";

const DAY_MS = 24 * 3_600_000;
const START = new Date("2027-02-08T20:00:00Z");
const daysIn = (days: number) => new Date(START.getTime() + days * DAY_MS);

type Scores = Record<number, [number, number] | [number, number, [number, number]]>;

/**
 * A drawn tournament whose Teams are named after their places ("A1" is the Team "a1"), one match a
 * day in the order of their numbers. `pairings` are the Teams already set in the knockout.
 */
function tournament(places: TournamentPlaces, scores: Scores, pairings: Record<number, [string, string]> = {}) {
  return matchesFor(places).map((plan): MatchState => {
    const [homeScore = null, awayScore = null, shootout] = scores[plan.number] ?? [];
    const [homeTeamId, awayTeamId] =
      plan.stage === "GROUP" ? [plan.home.toLowerCase(), plan.away.toLowerCase()] : (pairings[plan.number] ?? [null, null]);
    return {
      ...plan,
      homeTeamId,
      awayTeamId,
      startAt: daysIn(plan.number),
      homeScore,
      awayScore,
      homeShootout: shootout?.[0] ?? null,
      awayShootout: shootout?.[1] ?? null,
      walkover: false,
    };
  });
}

/** Group matches with 8 places: 1, 2, 5, 6, 9, 10 in A and 3, 4, 7, 8, 11, 12 in B. The lower place always wins. */
const GROUP_A: Scores = { 1: [1, 0], 2: [1, 0], 5: [2, 0], 6: [1, 0], 9: [1, 0], 10: [1, 0] };
const GROUP_B: Scores = { 3: [1, 0], 4: [1, 0], 7: [2, 0], 8: [1, 0], 11: [1, 0], 12: [1, 0] };
const SEMI_FINALS: Record<number, [string, string]> = { 13: ["a1", "b2"], 14: ["b1", "a2"] };

const pairingsOf = (matches: MatchState[], now = daysIn(12.5)) =>
  Object.fromEntries(
    findNewPairings(matches, "seed", now).map(({ match, homeTeamId, awayTeamId }) => [
      match.number,
      [homeTeamId, awayTeamId],
    ]),
  );

describe("findNewPairings", () => {
  it("sends the first two of each group to the semi-finals", () => {
    expect(pairingsOf(tournament(8, { ...GROUP_A, ...GROUP_B }))).toEqual(SEMI_FINALS);
  });

  it("places the Teams of a group as soon as it is over, and nobody from one that isn't", () => {
    const { 12: _last, ...unfinished } = GROUP_B;
    expect(pairingsOf(tournament(8, { ...GROUP_A, ...unfinished }))).toEqual({ 13: ["a1", null], 14: [null, "a2"] });
  });

  it("has nothing to change once the Teams are set", () => {
    expect(pairingsOf(tournament(8, { ...GROUP_A, ...GROUP_B }, SEMI_FINALS))).toEqual({});
  });

  it("sends the winners on, by the shootout when the score is level", () => {
    const played: Scores = { ...GROUP_A, ...GROUP_B, 13: [2, 0], 14: [2, 2, [3, 4]] };
    expect(pairingsOf(tournament(8, played, SEMI_FINALS), daysIn(14.5))).toEqual({ 15: ["a1", "a2"] });
  });

  it("keeps the two Teams of a group apart until the final, with 16 places", () => {
    // In every group the lower place wins, the first one by more.
    const scores = Object.fromEntries(
      matchesFor(16)
        .filter((match) => match.stage === "GROUP")
        .map(({ number, home }) => [number, home.endsWith("1") ? [3, 0] : [1, 0]]),
    ) as Scores;
    expect(pairingsOf(tournament(16, scores), daysIn(24.5))).toEqual({
      25: ["a1", "b2"],
      26: ["c1", "d2"],
      27: ["b1", "a2"],
      28: ["d1", "c2"],
    });
  });

  describe("when a score is corrected", () => {
    // a2 beats a1 in match 1, so a2 finishes first and a1 second.
    const a2First: Scores = { ...GROUP_A, ...GROUP_B, 1: [0, 5] };
    // a1 loses twice, so a2 and a3 go through, in that order.
    const a1Out: Scores = { ...GROUP_A, ...GROUP_B, 1: [0, 5], 5: [0, 5] };

    it("puts the right Teams in the next matches", () => {
      expect(pairingsOf(tournament(8, a2First, SEMI_FINALS))).toEqual({ 13: ["a2", "b2"], 14: ["b1", "a1"] });
    });

    it("never changes a match that has started, nor puts one of its Teams in another", () => {
      // Match 13 starts on day 13 with a1, which is now second. Match 14 would be a1's.
      expect(pairingsOf(tournament(8, a2First, SEMI_FINALS), daysIn(13))).toEqual({});
      // a1 should be out and is playing. a2 has every right to its place, so a3 can't have it.
      expect(pairingsOf(tournament(8, a1Out, SEMI_FINALS), daysIn(13))).toEqual({});
    });

    it("gives the open place to the Team that should be in the started match", () => {
      // a3 finishes first, a1 second and a2 third. a1 is playing a3's match, so a3 takes a2's.
      const a3First: Scores = { ...GROUP_A, ...GROUP_B, 5: [0, 3], 9: [3, 0] };
      expect(pairingsOf(tournament(8, a3First, SEMI_FINALS))).toEqual({ 13: ["a3", "b2"], 14: ["b1", "a1"] });
      expect(pairingsOf(tournament(8, a3First, SEMI_FINALS), daysIn(13))).toEqual({ 14: ["b1", "a3"] });
    });

    it("still changes the second place when the started match has the right first", () => {
      // a3 beats a2 in match 10, by enough to finish second. a1 is still first.
      const a3Second: Scores = { ...GROUP_A, ...GROUP_B, 10: [0, 5] };
      expect(pairingsOf(tournament(8, a3Second, SEMI_FINALS), daysIn(13))).toEqual({ 14: ["b1", "a3"] });
    });

    it("changes the final until it starts", () => {
      const corrected: Scores = { ...GROUP_A, ...GROUP_B, 13: [0, 1], 14: [1, 0] };
      const final = { ...SEMI_FINALS, 15: ["a1", "b1"] as [string, string] };
      expect(pairingsOf(tournament(8, corrected, final), daysIn(14.5))).toEqual({ 15: ["b2", "b1"] });
      expect(pairingsOf(tournament(8, corrected, final), daysIn(15))).toEqual({});
    });
  });

  it("changes one semi-final though the other has started with a Team that should be out", () => {
    // After a correction, a1 and b1 lost their quarter-finals. Match 29 has started with a1.
    const quarterFinals: Record<number, [string, string]> = {
      25: ["a1", "b2"],
      26: ["c1", "d2"],
      27: ["b1", "a2"],
      28: ["d1", "c2"],
    };
    const semiFinals: Record<number, [string, string]> = { 29: ["a1", "c1"], 30: ["b1", "d1"] };
    const groups = Object.fromEntries(
      matchesFor(16)
        .filter((match) => match.stage === "GROUP")
        .map(({ number, home }) => [number, home.endsWith("1") ? [3, 0] : [1, 0]]),
    ) as Scores;
    const corrected: Scores = { ...groups, 25: [0, 1], 26: [1, 0], 27: [0, 1], 28: [1, 0] };
    expect(pairingsOf(tournament(16, corrected, { ...quarterFinals, ...semiFinals }), daysIn(29))).toEqual({
      30: ["a2", "d1"],
    });
  });

  it("fills a match whose time has passed when the round before is scored late", () => {
    expect(pairingsOf(tournament(8, { ...GROUP_A, ...GROUP_B }), daysIn(20))).toEqual(SEMI_FINALS);
  });
});

describe("winnerOf", () => {
  const final = (match: Partial<MatchState>): MatchState => ({
    ...tournament(8, {}, { 15: ["a1", "b1"] }).at(-1)!,
    ...match,
  });

  it("is nobody before there is a score, nor when neither Team came", () => {
    expect(winnerOf(final({}))).toBeNull();
    expect(winnerOf(final({ homeScore: 0, awayScore: 0, walkover: true }))).toBeNull();
  });

  it("is the Team with more goals, or the one that won the shootout", () => {
    expect(winnerOf(final({ homeScore: 0, awayScore: 1 }))).toBe("b1");
    expect(winnerOf(final({ homeScore: 2, awayScore: 2, homeShootout: 4, awayShootout: 3 }))).toBe("a1");
  });
});
