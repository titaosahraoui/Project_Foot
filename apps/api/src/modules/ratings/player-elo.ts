import {
  nextDivision,
  PLACEMENT_MATCHES,
  STARTING_ELO,
  type DivisionLevel,
} from "@footconnect/shared";
import { expectedScore } from "./elo";

/** Player Elo rules (Spec 17). Pure: the service decides who is in each Lineup. */

export interface RatedPlayer {
  userId: string;
  elo: number;
  /** Rated matches before this one. */
  ratedMatches: number;
}

export interface PlayerEloChange {
  userId: string;
  before: number;
  expected: number;
  actual: 0 | 0.5 | 1;
  kFactor: 32 | 64;
  change: number;
  after: number;
  /** Which rated match this is for the Player, from 1. */
  matchNumber: number;
}

const K_FACTOR = 32;
const PLACEMENT_K_FACTOR = 64;

/** Only for a Lineup with someone in it. */
const averageElo = (lineup: RatedPlayer[]) =>
  lineup.reduce((sum, player) => sum + player.elo, 0) / lineup.length;

/** Halves round away from zero, so both sides of a match mirror. Never -0. */
const roundChange = (change: number) =>
  Math.sign(change) * Math.round(Math.abs(change)) || 0;

const actualScore = (scored: number, conceded: number) =>
  scored > conceded ? 1 : scored === conceded ? 0.5 : 0;

function changesFor(
  lineup: RatedPlayer[],
  expected: number,
  actual: 0 | 0.5 | 1,
): PlayerEloChange[] {
  return lineup.map(({ userId, elo, ratedMatches }) => {
    const kFactor =
      ratedMatches < PLACEMENT_MATCHES ? PLACEMENT_K_FACTOR : K_FACTOR;
    const change = roundChange(kFactor * (actual - expected));
    return {
      userId,
      before: elo,
      expected,
      actual,
      kFactor,
      change,
      after: Math.max(0, elo + change),
      matchNumber: ratedMatches + 1,
    };
  });
}

/** Leaves anyone named in both Lineups out of both: they aren't rated for the match. */
export function ratedSides<P extends { userId: string }>(
  home: P[],
  away: P[],
): { home: P[]; away: P[] } {
  const homeIds = new Set(home.map((player) => player.userId));
  const awayIds = new Set(away.map((player) => player.userId));
  return {
    home: home.filter((player) => !awayIds.has(player.userId)),
    away: away.filter((player) => !homeIds.has(player.userId)),
  };
}

/** The Elo a Team starts its first Verified Result from, given its Lineup before the match. */
export function startingTeamElo(lineup: RatedPlayer[]): number {
  return lineup.length === 0 ? STARTING_ELO : Math.round(averageElo(lineup));
}

/**
 * Every Player's change for one match, from the average Elo of each Lineup before it.
 * Expects Lineups that went through `ratedSides`. Where a Lineup is empty, that Team's
 * Elo before the match stands in for its average, and none of its Players are rated.
 */
export function calculatePlayerChanges(input: {
  home: RatedPlayer[];
  away: RatedPlayer[];
  homeTeamElo: number;
  awayTeamElo: number;
  homeScore: number;
  awayScore: number;
}): { home: PlayerEloChange[]; away: PlayerEloChange[] } {
  const { home, away, homeTeamElo, awayTeamElo, homeScore, awayScore } = input;
  const homeSideElo = home.length === 0 ? homeTeamElo : averageElo(home);
  const awaySideElo = away.length === 0 ? awayTeamElo : averageElo(away);
  return {
    home: changesFor(
      home,
      expectedScore(homeSideElo, awaySideElo),
      actualScore(homeScore, awayScore),
    ),
    away: changesFor(
      away,
      expectedScore(awaySideElo, homeSideElo),
      actualScore(awayScore, homeScore),
    ),
  };
}

/** What a Player carries from one rated match to the next. */
export interface PlayerRecord extends RatedPlayer {
  /** Null during Placement. */
  division: DivisionLevel | null;
}

export interface PlayerMatchRating extends PlayerEloChange {
  /** Null up to the match that ends Placement. */
  divisionBefore: DivisionLevel | null;
  /** Null during Placement. */
  divisionAfter: DivisionLevel | null;
}

const newPlayer = (userId: string): PlayerRecord => ({
  userId,
  elo: STARTING_ELO,
  ratedMatches: 0,
  division: null,
});

/**
 * Everything one Verified Result does to Player ratings, and each Team's Elo before it.
 * Live play, the rebuild command and the seed all use it, so they can't disagree.
 *
 * @param input.players Records before the match. A Player without one is new.
 * @param input.homeTeamElo The Team's Elo before the match, or null when this is its first
 *   Verified Result: it then starts from its Lineup.
 */
export function rateMatch(input: {
  players: ReadonlyMap<string, PlayerRecord>;
  homePlayerIds: string[];
  awayPlayerIds: string[];
  homeTeamElo: number | null;
  awayTeamElo: number | null;
  homeScore: number;
  awayScore: number;
}): {
  homeTeamElo: number;
  awayTeamElo: number;
  home: PlayerMatchRating[];
  away: PlayerMatchRating[];
} {
  const { players, homeScore, awayScore } = input;
  const record = (userId: string) => players.get(userId) ?? newPlayer(userId);
  const { home, away } = ratedSides(
    input.homePlayerIds.map(record),
    input.awayPlayerIds.map(record),
  );
  const homeTeamElo = input.homeTeamElo ?? startingTeamElo(home);
  const awayTeamElo = input.awayTeamElo ?? startingTeamElo(away);
  const changes = calculatePlayerChanges({
    home,
    away,
    homeTeamElo,
    awayTeamElo,
    homeScore,
    awayScore,
  });
  const withDivision = (change: PlayerEloChange): PlayerMatchRating => ({
    ...change,
    divisionBefore:
      change.matchNumber <= PLACEMENT_MATCHES ? null : record(change.userId).division,
    divisionAfter:
      change.matchNumber < PLACEMENT_MATCHES
        ? null
        : nextDivision(record(change.userId).division, change.after),
  });
  return {
    homeTeamElo,
    awayTeamElo,
    home: changes.home.map(withDivision),
    away: changes.away.map(withDivision),
  };
}
