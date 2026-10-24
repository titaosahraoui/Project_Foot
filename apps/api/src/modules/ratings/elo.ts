/**
 * Standard team Elo calculation (M12-T01)
 *
 * Implements the standard two-team zero-sum Elo rating formula:
 * - Expected score is determined using the logistic curve:
 *     expected = 1 / (1 + 10 ** ((opponent - rating) / 400))
 * - Actual score is 1 for win, 0.5 for draw, 0 for loss.
 * - Home delta is rounded using Math.round(kFactor * (actual - expected)).
 * - Away delta is set to -homeDelta to maintain strict zero-sum symmetry.
 * - Result ratings ('after') are constrained to never become negative.
 */

export interface TeamEloResult {
  before: number;
  expected: number;
  actual: number;
  delta: number;
  after: number;
}

export interface EloDeltaResult {
  home: TeamEloResult;
  away: TeamEloResult;
}

/**
 * Calculates the expected score for a team with rating `rating`
 * playing against an opponent with rating `opponent`.
 *
 * Formula:
 *   expected = 1 / (1 + 10 ** ((opponent - rating) / 400))
 */
export function expectedScore(rating: number, opponent: number): number {
  return 1 / (1 + Math.pow(10, (opponent - rating) / 400));
}

/**
 * Calculates Elo rating changes for a match between home and away teams.
 *
 * @param homeRating Pre-match rating of the home team.
 * @param awayRating Pre-match rating of the away team.
 * @param homeScore Number of goals scored by the home team.
 * @param awayScore Number of goals scored by the away team.
 * @param kFactor Rating change multiplier (defaults to 32).
 * @returns Rating details before and after the match for both teams.
 */
export function calculateEloDelta(
  homeRating: number,
  awayRating: number,
  homeScore: number,
  awayScore: number,
  kFactor: number = 32,
): EloDeltaResult {
  const homeActual =
    homeScore > awayScore ? 1 : homeScore === awayScore ? 0.5 : 0;
  const awayActual =
    awayScore > homeScore ? 1 : homeScore === awayScore ? 0.5 : 0;

  const homeExpected = expectedScore(homeRating, awayRating);
  const awayExpected = expectedScore(awayRating, homeRating);

  const homeDelta = Math.round(kFactor * (homeActual - homeExpected)) || 0;
  const awayDelta = -homeDelta || 0;

  const homeAfter = Math.max(0, homeRating + homeDelta);
  const awayAfter = Math.max(0, awayRating + awayDelta);

  return {
    home: {
      before: homeRating,
      expected: homeExpected,
      actual: homeActual,
      delta: homeDelta,
      after: homeAfter,
    },
    away: {
      before: awayRating,
      expected: awayExpected,
      actual: awayActual,
      delta: awayDelta,
      after: awayAfter,
    },
  };
}
