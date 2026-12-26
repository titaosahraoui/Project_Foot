import { Prisma, type TeamRating } from "@prisma/client";
import {
  applyVerifiedResultInputSchema,
  citySchema,
  DEFAULT_CITY,
  leaderboardQuerySchema,
  nextDivision,
  PLACEMENT_MATCHES,
  STARTING_ELO,
  type ApplyVerifiedResultInput,
  type City,
  type DivisionLevel,
  type LeaderboardEntry,
  type LeaderboardQuery,
  type PaginatedLeaderboard,
  type PaginatedRatingHistory,
  type PlayerRatingSummary,
  type PlayerSeenMatches,
  type TeamCompetitiveSummary,
  type TeamRatingSummary,
  type ViewerPlayerRating,
  type WaitingPromotion,
} from "@footconnect/shared";
import { withTransaction, type RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import { logger } from "../../lib/logger";
import { metrics } from "../../lib/observability";
import * as bookingsService from "../bookings/bookings.service";
import * as notificationsService from "../notifications/notifications.service";
import * as usersService from "../users/users.service";
import { calculateEloDelta } from "./elo";
import {
  rateMatch,
  ratedSides,
  type PlayerMatchRating,
  type PlayerRecord,
  type RatedPlayer,
} from "./player-elo";
import { matchPromotion, waitingPromotion } from "./promotion";
import * as repo from "./ratings.repository";

/** A Team without a rating yet starts at 1000, Unranked. */
function toCompetitiveSummary(rating?: TeamRating | null): TeamCompetitiveSummary {
  return {
    rating: rating?.rating ?? STARTING_ELO,
    matchesPlayed: rating?.matchesPlayed ?? 0,
    wins: rating?.wins ?? 0,
    draws: rating?.draws ?? 0,
    losses: rating?.losses ?? 0,
    division: toDivision(rating?.division),
  };
}

const toDivision = (level?: number | null) => (level ?? null) as DivisionLevel | null;

export async function getTeamRating(
  teamId: string,
  tx?: RepositoryContext,
): Promise<TeamCompetitiveSummary> {
  return toCompetitiveSummary(await repo.findRatingByTeamId(teamId, tx));
}

export async function getTeamRatingSummary(
  teamId: string,
  tx?: RepositoryContext,
): Promise<TeamRatingSummary> {
  const team = await repo.findTeamForRating(teamId, tx);
  if (!team) {
    throw new HttpError(404, "Team not found", "NOT_FOUND");
  }
  const [rating, placement] = await Promise.all([
    repo.findRatingByTeamId(teamId, tx),
    repo.findCityRank(teamId, team.city, tx),
  ]);
  return {
    teamId: team.id,
    city: team.city,
    ...placement,
    ...toCompetitiveSummary(rating),
    createdAt: rating?.createdAt ? (rating.createdAt instanceof Date ? rating.createdAt.toISOString() : String(rating.createdAt)) : undefined,
    updatedAt: rating?.updatedAt ? (rating.updatedAt instanceof Date ? rating.updatedAt.toISOString() : String(rating.updatedAt)) : undefined,
  };
}

export async function getTeamRatingsBatch(
  teamIds: string[],
  tx?: RepositoryContext,
): Promise<Map<string, TeamCompetitiveSummary>> {
  if (teamIds.length === 0) {
    return new Map();
  }
  const records = await repo.findRatingsByTeamIds(teamIds, tx);
  const byTeam = new Map(records.map((record) => [record.teamId, record]));
  return new Map(teamIds.map((id) => [id, toCompetitiveSummary(byTeam.get(id))]));
}

export async function createInitialTeamRating(
  teamId: string,
  tx?: RepositoryContext,
): Promise<TeamCompetitiveSummary> {
  return toCompetitiveSummary(await repo.createInitialRating(teamId, tx));
}

// ---------------------------------------------------------------------------
// Rating History (M12-T02)
// ---------------------------------------------------------------------------

export function toRatingHistoryEntryDto(h: {
  id: string;
  teamId: string;
  opponentTeamId: string;
  matchId: string;
  ratingBefore: number;
  expectedScore: { toNumber?: () => number } | number | string;
  actualScore: { toNumber?: () => number } | number | string;
  ratingChange: number;
  ratingAfter: number;
  createdAt: Date | string;
  opponentTeam?: { id: string; name: string; logoUrl?: string | null } | null;
  match?: {
    id: string;
    result?: {
      homeScore?: number;
      awayScore?: number;
      verificationMethod?: string;
    } | null;
  } | null;
}) {
  return {
    id: h.id,
    teamId: h.teamId,
    opponentTeamId: h.opponentTeamId,
    matchId: h.matchId,
    ratingBefore: h.ratingBefore,
    expectedScore:
      typeof h.expectedScore === "number"
        ? h.expectedScore
        : typeof (h.expectedScore as any)?.toNumber === "function"
          ? (h.expectedScore as any).toNumber()
          : Number(h.expectedScore),
    actualScore:
      typeof h.actualScore === "number"
        ? h.actualScore
        : typeof (h.actualScore as any)?.toNumber === "function"
          ? (h.actualScore as any).toNumber()
          : Number(h.actualScore),
    ratingChange: h.ratingChange,
    ratingAfter: h.ratingAfter,
    createdAt:
      h.createdAt instanceof Date ? h.createdAt.toISOString() : String(h.createdAt),
    opponent: h.opponentTeam
      ? {
          id: h.opponentTeam.id,
          name: h.opponentTeam.name,
          logoUrl: h.opponentTeam.logoUrl ?? null,
        }
      : undefined,
    match: h.match?.result
      ? {
          id: h.match.id,
          homeScore: h.match.result.homeScore,
          awayScore: h.match.result.awayScore,
          verificationMethod: h.match.result.verificationMethod,
        }
      : undefined,
  };
}

export async function getTeamRatingHistory(
  teamId: string,
  options?: { page?: number; pageSize?: number },
  tx?: RepositoryContext,
): Promise<PaginatedRatingHistory> {
  const team = await repo.findTeamForRating(teamId, tx);
  if (!team) {
    throw new HttpError(404, "Team not found", "NOT_FOUND");
  }

  const page = options?.page ?? 1;
  const pageSize = options?.pageSize ?? 20;
  const skip = (page - 1) * pageSize;
  const take = pageSize;

  const [items, total] = await Promise.all([
    repo.findRatingHistoriesByTeamId(teamId, { skip, take }, tx),
    repo.countRatingHistoriesByTeamId(teamId, tx),
  ]);

  return {
    items: items.map(toRatingHistoryEntryDto),
    total,
    page,
    pageSize,
  };
}

/** The city an `area` names, in any letter case. Older apps send "algiers", or none. */
function cityOf(area: string): City | null {
  return citySchema.safeParse(area.trim().toUpperCase() || DEFAULT_CITY).data ?? null;
}

export async function getLeaderboard(
  query: LeaderboardQuery,
  tx?: RepositoryContext,
): Promise<PaginatedLeaderboard> {
  const parsed = leaderboardQuerySchema.parse(query);
  const page = parsed.page;
  const pageSize = parsed.pageSize;
  const skip = (page - 1) * pageSize;
  const take = pageSize;

  const city = cityOf(parsed.area);
  if (!city) return { items: [], total: 0, page, pageSize };

  const [rows, total] = await Promise.all([
    repo.findLeaderboardEntries({ city, skip, take }, tx),
    repo.countLeaderboardEntries(city, tx),
  ]);

  const teamIds = rows.map((r) => r.teamId);
  const reliabilities = await bookingsService.getTeamReliabilityBatch(teamIds, tx);

  const items: LeaderboardEntry[] = rows.map((row, index) => {
    const rank = skip + index + 1;
    const reliability = reliabilities.get(row.teamId) ?? null;
    return {
      rank,
      team: {
        id: row.team.id,
        name: row.team.name,
        logoUrl: row.team.logoUrl ?? null,
        memberCount: row.team._count?.members ?? 0,
      },
      rating: row.rating,
      matchesPlayed: row.matchesPlayed,
      wins: row.wins,
      draws: row.draws,
      losses: row.losses,
      division: toDivision(row.division),
      reliability,
    };
  });

  return {
    items,
    total,
    page,
    pageSize,
  };
}

// ---------------------------------------------------------------------------
// Player Elo (Spec 17)
// ---------------------------------------------------------------------------

const toPlayerRecord = (row: repo.PlayerRatingRow): PlayerRecord => ({
  userId: row.userId,
  elo: row.rating,
  ratedMatches: row.matchesPlayed,
  division: toDivision(row.division),
});

/**
 * Real Player Elos, Placement included, with 1000 and 0 matches for anyone not rated yet.
 * For internal use: a Player in Placement must never see theirs.
 */
export async function getPlayerElos(
  userIds: string[],
  tx?: RepositoryContext,
): Promise<Map<string, RatedPlayer>> {
  const rows = await repo.findPlayerRatings(userIds, tx);
  const rated = new Map(rows.map((row) => [row.userId, row]));
  return new Map(
    userIds.map((userId) => [
      userId,
      {
        userId,
        elo: rated.get(userId)?.rating ?? STARTING_ELO,
        ratedMatches: rated.get(userId)?.matchesPlayed ?? 0,
      },
    ]),
  );
}

/** What Players may see of each other's rating: nothing but the count during Placement. */
export async function getPlayerRatingSummaries(
  userIds: string[],
  tx?: RepositoryContext,
): Promise<Map<string, PlayerRatingSummary>> {
  const rows = new Map((await repo.findPlayerRatings(userIds, tx)).map((row) => [row.userId, row]));
  return new Map(
    userIds.map((userId) => {
      const row = rows.get(userId);
      const placed = row && row.matchesPlayed >= PLACEMENT_MATCHES;
      return [
        userId,
        {
          userId,
          elo: placed ? row.rating : null,
          division: placed ? toDivision(row.division) : null,
          ratedMatches: row?.matchesPlayed ?? 0,
        },
      ];
    }),
  );
}

export async function getPlayerRating(userId: string): Promise<PlayerRatingSummary> {
  const { roles } = await usersService.getProfile(userId);
  if (!roles.includes("PLAYER")) {
    throw new HttpError(404, "Player not found", "NOT_FOUND");
  }
  return (await getPlayerRatingSummaries([userId])).get(userId)!;
}

/** What a match did to one Player's Elo, or null when it didn't rate them. */
export async function getPlayerMatchChange(
  matchId: string,
  userId: string,
  tx?: RepositoryContext,
): Promise<ViewerPlayerRating | null> {
  const history = await repo.findPlayerRatingHistory(matchId, userId, tx);
  if (!history) return null;
  const { matchNumber, ratingChange, ratingAfter, divisionBefore, divisionAfter } = history;
  return {
    matchNumber,
    change: matchNumber > PLACEMENT_MATCHES ? ratingChange : null,
    after: matchNumber >= PLACEMENT_MATCHES ? ratingAfter : null,
    divisionBefore: toDivision(divisionBefore),
    divisionAfter: toDivision(divisionAfter),
  };
}

/** The Team a match rated the Player for, or null when it didn't rate them. */
export async function getRatedTeamId(
  matchId: string,
  userId: string,
  tx?: RepositoryContext,
): Promise<string | null> {
  return (await repo.findPlayerRatingHistory(matchId, userId, tx))?.teamId ?? null;
}

// ---------------------------------------------------------------------------
// Promotions (Spec 18)
// ---------------------------------------------------------------------------

const NOTHING_RATED: PlayerSeenMatches = { matchNumber: 0, seenMatches: 0 };

/** The Promotion or first Division the Player hasn't seen yet, and what to mark once they have. */
export async function getWaitingPromotion(
  userId: string,
  tx?: RepositoryContext,
): Promise<WaitingPromotion> {
  const rating = await repo.findSeenPlayerRating(userId, tx);
  if (!rating) return { ...NOTHING_RATED, promotion: null };
  const { matchesPlayed, seenMatches } = rating;
  // Bounded by the rating just read: a result verified since then waits for the next call.
  const histories = await repo.findPlayerRatingHistories(
    userId,
    { from: seenMatches, to: matchesPlayed },
    tx,
  );

  const seen: PlayerSeenMatches = { matchNumber: matchesPlayed, seenMatches };
  const waiting = waitingPromotion({ ...toPlayerRecord(rating), seenMatches }, histories);
  if (!waiting) return { ...seen, promotion: null };
  const { matchId, ...promotion } = waiting;
  const match = await repo.findRatedMatchResult(matchId, userId, tx);
  if (!match?.result) return { ...seen, promotion: null };
  const { id, homeTeam, awayTeam, result } = match;
  return { ...seen, promotion: { ...promotion, match: { id, homeTeam, awayTeam, ...result } } };
}

/** Marks the Player's matches as seen up to `matchNumber`. A repeated or late call changes nothing. */
export async function markMatchesSeen(
  userId: string,
  matchNumber: number,
): Promise<PlayerSeenMatches> {
  await repo.raiseSeenMatches(userId, matchNumber);
  const rating = await repo.findSeenPlayerRating(userId);
  return rating
    ? { matchNumber: rating.matchesPlayed, seenMatches: rating.seenMatches }
    : NOTHING_RATED;
}

function toPlayerHistory(
  player: PlayerMatchRating,
  { matchId, teamId, createdAt }: { matchId: string; teamId: string; createdAt: Date },
): Prisma.PlayerRatingHistoryCreateManyInput {
  return {
    userId: player.userId,
    teamId,
    matchId,
    ratingBefore: player.before,
    expectedScore: new Prisma.Decimal(player.expected.toFixed(4)),
    actualScore: new Prisma.Decimal(player.actual.toFixed(4)),
    kFactor: player.kFactor,
    ratingChange: player.change,
    ratingAfter: player.after,
    matchNumber: player.matchNumber,
    divisionBefore: player.divisionBefore,
    divisionAfter: player.divisionAfter,
    createdAt,
  };
}

// ---------------------------------------------------------------------------
// Apply Verified Result (M12-T03)
// ---------------------------------------------------------------------------

/**
 * Moves both Teams' Elo and every rated Player's, together and once per match. A retry
 * returns the earlier result.
 */
export async function applyVerifiedResult(
  input: ApplyVerifiedResultInput,
  tx?: RepositoryContext,
) {
  const parsed = applyVerifiedResultInputSchema.parse(input);

  if (parsed.homeTeamId === parsed.awayTeamId) {
    throw new HttpError(400, "Home and away teams must be distinct", "VALIDATION_ERROR");
  }

  const execute = async (currentTx: RepositoryContext) => {
    // 1. Fast-path idempotency check: if histories already exist for this match, return them unchanged.
    const preCheck = await repo.findRatingHistoriesByMatchId(parsed.matchId, currentTx);
    if (preCheck.length >= 2) {
      return preCheck;
    }

    // 2. Lock both TeamRating rows in deterministic team-ID order to prevent deadlocks
    const sortedTeamIds = [parsed.homeTeamId, parsed.awayTeamId].sort();
    const lockedFirst = await repo.lockTeamRating(sortedTeamIds[0]!, currentTx);
    const lockedSecond = await repo.lockTeamRating(sortedTeamIds[1]!, currentTx);

    // 3. Double-check after acquiring locks in case a concurrent transaction finished
    const doubleCheck = await repo.findRatingHistoriesByMatchId(parsed.matchId, currentTx);
    if (doubleCheck.length >= 2) {
      return doubleCheck;
    }

    // Map locked rows to home and away teams
    const homeLocked = sortedTeamIds[0] === parsed.homeTeamId ? lockedFirst : lockedSecond;
    const awayLocked = sortedTeamIds[1] === parsed.awayTeamId ? lockedSecond : lockedFirst;

    // 4. Lock the Players after the Teams. Another result with one of them waits here.
    const asPlayer = (userId: string) => ({ userId });
    const rated = ratedSides(
      parsed.homePlayerIds.map(asPlayer),
      parsed.awayPlayerIds.map(asPlayer),
    );
    const lockedPlayers = await repo.lockPlayerRatings(
      [...rated.home, ...rated.away].map((player) => player.userId),
      currentTx,
    );

    // 5. Calculate from the ratings before the match. A Team's first result sets its starting Elo.
    const playerRatings = rateMatch({
      players: new Map(lockedPlayers.map((row) => [row.userId, toPlayerRecord(row)])),
      homePlayerIds: parsed.homePlayerIds,
      awayPlayerIds: parsed.awayPlayerIds,
      homeTeamElo: homeLocked.matchesPlayed === 0 ? null : homeLocked.rating,
      awayTeamElo: awayLocked.matchesPlayed === 0 ? null : awayLocked.rating,
      homeScore: parsed.homeScore,
      awayScore: parsed.awayScore,
    });
    const elo = calculateEloDelta(
      playerRatings.homeTeamElo,
      playerRatings.awayTeamElo,
      parsed.homeScore,
      parsed.awayScore,
    );

    // 6. Update rating, Division and matchesPlayed/wins/draws/losses
    let homeWins = homeLocked.wins;
    let homeDraws = homeLocked.draws;
    let homeLosses = homeLocked.losses;
    let awayWins = awayLocked.wins;
    let awayDraws = awayLocked.draws;
    let awayLosses = awayLocked.losses;

    if (parsed.homeScore > parsed.awayScore) {
      homeWins += 1;
      awayLosses += 1;
    } else if (parsed.homeScore === parsed.awayScore) {
      homeDraws += 1;
      awayDraws += 1;
    } else {
      homeLosses += 1;
      awayWins += 1;
    }

    await repo.updateTeamCompetitiveRecord(
      parsed.homeTeamId,
      {
        rating: elo.home.after,
        matchesPlayed: homeLocked.matchesPlayed + 1,
        wins: homeWins,
        draws: homeDraws,
        losses: homeLosses,
        division: nextDivision(toDivision(homeLocked.division), elo.home.after),
      },
      currentTx,
    );

    await repo.updateTeamCompetitiveRecord(
      parsed.awayTeamId,
      {
        rating: elo.away.after,
        matchesPlayed: awayLocked.matchesPlayed + 1,
        wins: awayWins,
        draws: awayDraws,
        losses: awayLosses,
        division: nextDivision(toDivision(awayLocked.division), elo.away.after),
      },
      currentTx,
    );

    const ratedPlayers = [...playerRatings.home, ...playerRatings.away];
    for (const player of ratedPlayers) {
      await repo.updatePlayerRating(
        {
          userId: player.userId,
          rating: player.after,
          matchesPlayed: player.matchNumber,
          division: player.divisionAfter,
        },
        currentTx,
      );
    }

    // 7. Insert the history rows: two Teams, and one per rated Player. Taken with every lock
    //    held, `now` puts results that share a Player in the order they were applied.
    const now = new Date();
    const homeHistoryData: repo.CreateRatingHistoryData = {
      teamId: parsed.homeTeamId,
      opponentTeamId: parsed.awayTeamId,
      matchId: parsed.matchId,
      ratingBefore: elo.home.before,
      expectedScore: new Prisma.Decimal(elo.home.expected.toFixed(4)),
      actualScore: new Prisma.Decimal(elo.home.actual.toFixed(4)),
      ratingChange: elo.home.delta,
      ratingAfter: elo.home.after,
      createdAt: now,
    };

    const awayHistoryData: repo.CreateRatingHistoryData = {
      teamId: parsed.awayTeamId,
      opponentTeamId: parsed.homeTeamId,
      matchId: parsed.matchId,
      ratingBefore: elo.away.before,
      expectedScore: new Prisma.Decimal(elo.away.expected.toFixed(4)),
      actualScore: new Prisma.Decimal(elo.away.actual.toFixed(4)),
      ratingChange: elo.away.delta,
      ratingAfter: elo.away.after,
      createdAt: now,
    };

    await repo.createRatingHistories([homeHistoryData, awayHistoryData], currentTx);
    await repo.createPlayerRatingHistories(
      [
        ...playerRatings.home.map((player) => ({ player, teamId: parsed.homeTeamId })),
        ...playerRatings.away.map((player) => ({ player, teamId: parsed.awayTeamId })),
      ].map(({ player, teamId }) =>
        toPlayerHistory(player, { matchId: parsed.matchId, teamId, createdAt: now }),
      ),
      currentTx,
    );
    await notificationsService.recordOutboxEvent(
      `elo:applied:${parsed.matchId}`,
      "elo.applied",
      {
        matchId: parsed.matchId,
        homeTeamId: parsed.homeTeamId,
        awayTeamId: parsed.awayTeamId,
        homeRatingChange: elo.home.delta,
        awayRatingChange: elo.away.delta,
      },
      currentTx,
    );

    const histories = await repo.findRatingHistoriesByMatchId(parsed.matchId, currentTx);
    const promoted = ratedPlayers.flatMap((player) => {
      const kind = matchPromotion(player);
      const { userId, divisionAfter: division, after: elo, change } = player;
      if (!kind || division === null) return [];
      return [{ userId, kind, division, elo, ...(kind === "PROMOTION" ? { change } : {}) }];
    });
    if (promoted.length > 0) {
      const teamName = (teamId: string) => histories.find((h) => h.teamId === teamId)!.team.name;
      await notificationsService.recordOutboxEvent(
        `player:promoted:${parsed.matchId}`,
        "player.promoted",
        {
          matchId: parsed.matchId,
          homeTeamName: teamName(parsed.homeTeamId),
          awayTeamName: teamName(parsed.awayTeamId),
          homeScore: parsed.homeScore,
          awayScore: parsed.awayScore,
          players: promoted,
        } satisfies notificationsService.PlayerPromotedPayload,
        currentTx,
      );
    }
    return histories;
  };

  try {
    const result = tx ? await execute(tx) : await withTransaction(execute);
    return result;
  } catch (err) {
    metrics.incrementCounter("rating_application_failures");
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Rebuilding Player ratings (Spec 17)
// ---------------------------------------------------------------------------

export interface RatedMatch {
  matchId: string;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  /** Empty when the match kept no Lineup for the Team. */
  homePlayerIds: string[];
  awayPlayerIds: string[];
}

/** Every Player's rating and history while matches are replayed one after another. */
export class PlayerRatingLedger {
  private readonly players = new Map<string, PlayerRecord>();
  readonly histories: Prisma.PlayerRatingHistoryCreateManyInput[] = [];

  /** Rates one match. The Teams' Elo is theirs before it, or null for a first result. */
  rate(
    match: RatedMatch,
    teams: { homeTeamElo: number | null; awayTeamElo: number | null; appliedAt: Date },
  ): ReturnType<typeof rateMatch> {
    const { homeTeamElo, awayTeamElo, appliedAt: createdAt } = teams;
    const rated = rateMatch({ ...match, players: this.players, homeTeamElo, awayTeamElo });
    for (const [side, teamId] of [
      [rated.home, match.homeTeamId],
      [rated.away, match.awayTeamId],
    ] as const) {
      for (const player of side) {
        const { userId, after, matchNumber, divisionAfter } = player;
        this.players.set(userId, {
          userId,
          elo: after,
          ratedMatches: matchNumber,
          division: divisionAfter,
        });
        this.histories.push(toPlayerHistory(player, { matchId: match.matchId, teamId, createdAt }));
      }
    }
    return rated;
  }

  /** Every match counts as seen: replaying the past promotes nobody. */
  get ratings(): repo.SeenPlayerRatingRow[] {
    return [...this.players.values()].map(({ userId, elo, ratedMatches, division }) => ({
      userId,
      rating: elo,
      matchesPlayed: ratedMatches,
      division,
      seenMatches: ratedMatches,
    }));
  }
}

export interface PlayerRatingsReplay {
  /** How many of the matches rated at least one Player. */
  matches: number;
  ratings: repo.SeenPlayerRatingRow[];
  histories: Prisma.PlayerRatingHistoryCreateManyInput[];
}

/** Every change to Player ratings waits until `tx` ends. */
export function lockEveryPlayerRating(tx: RepositoryContext): Promise<void> {
  return repo.lockPlayerRatingsTable(tx);
}

/**
 * What Player ratings would be if every Player started again. Writes nothing.
 *
 * Follows the order the Teams' Elo was applied in, not `verifiedAt`: the worker can verify a
 * match late and record its deadline as the time, so the two orders can differ.
 */
export async function replayPlayerRatings(
  matches: RatedMatch[],
  tx?: RepositoryContext,
): Promise<PlayerRatingsReplay> {
  const byId = new Map(matches.map((match) => [match.matchId, match]));
  const applied = new Map<string, { appliedAt: Date; eloBefore: Map<string, number> }>();
  for (const history of await repo.findRatingHistoriesInOrder(tx)) {
    const entry = applied.get(history.matchId) ?? { appliedAt: history.createdAt, eloBefore: new Map() };
    entry.eloBefore.set(history.teamId, history.ratingBefore);
    applied.set(history.matchId, entry);
  }

  const ledger = new PlayerRatingLedger();
  let rated = 0;
  for (const [matchId, { appliedAt, eloBefore }] of applied) {
    const match = byId.get(matchId);
    if (!match) continue;
    const { home, away } = ledger.rate(match, {
      homeTeamElo: eloBefore.get(match.homeTeamId) ?? null,
      awayTeamElo: eloBefore.get(match.awayTeamId) ?? null,
      appliedAt,
    });
    if (home.length + away.length > 0) rated += 1;
  }
  return { matches: rated, ratings: ledger.ratings, histories: ledger.histories };
}

/** Replaces every Player's rating and history. Call `lockEveryPlayerRating` first. */
export function replacePlayerRatings(
  { ratings, histories }: PlayerRatingsReplay,
  tx: RepositoryContext,
): Promise<void> {
  return repo.replaceAllPlayerRatings(ratings, histories, tx);
}

// ---------------------------------------------------------------------------
// Match Rating History Invariant Verification (M12-T06)
// ---------------------------------------------------------------------------

export interface MatchRatingHistoryInvariantResult {
  valid: boolean;
  totalVerifiedMatches: number;
  repairablePreApplicationMatches: Array<{ matchId: string }>;
  violations: Array<{ matchId: string; historyCount: number; teamIds: string[] }>;
}

/**
 * Enforces and verifies the one-result-one-rating invariant for VERIFIED matches:
 * Every VERIFIED match must have either:
 *   - 0 histories: Documented as a repairable pre-application state (logged as info).
 *   - 2 histories: Exactly one history per team (home and away) representing atomic Elo application.
 * Any other count (e.g. 1 or > 2) is a fatal invariant violation (logged as error).
 */
export async function verifyMatchRatingHistoryInvariants(
  matchId?: string,
  tx?: RepositoryContext,
): Promise<MatchRatingHistoryInvariantResult> {
  const records = await repo.findVerifiedMatchesRatingHistoryCounts(matchId, tx);
  const repairablePreApplicationMatches: Array<{ matchId: string }> = [];
  const violations: Array<{ matchId: string; historyCount: number; teamIds: string[] }> = [];

  for (const record of records) {
    if (record.historyCount === 0) {
      // Document zero as a repairable pre-application state and expose in logs
      logger.info(
        { matchId: record.matchId, state: "REPAIRABLE_PRE_APPLICATION" },
        "Match is in repairable pre-application state (VERIFIED with 0 rating histories)",
      );
      repairablePreApplicationMatches.push({ matchId: record.matchId });
    } else if (record.historyCount === 2) {
      // Invariant satisfied: exactly 2 histories (one for home, one for away)
    } else {
      // Invariant violation: exactly 1 or more than 2 histories
      logger.error(
        {
          matchId: record.matchId,
          historyCount: record.historyCount,
          teamIds: record.teamIds,
          invariant: "EVERY_VERIFIED_MATCH_ZERO_OR_TWO_HISTORIES",
        },
        "INVARIANT VIOLATION: VERIFIED match has invalid rating history count (must be 0 or 2, never 1)",
      );
      violations.push({
        matchId: record.matchId,
        historyCount: record.historyCount,
        teamIds: record.teamIds,
      });
    }
  }

  return {
    valid: violations.length === 0,
    totalVerifiedMatches: records.length,
    repairablePreApplicationMatches,
    violations,
  };
}

export async function getMatchRatingChanges(matchId: string, tx?: RepositoryContext) {
  const histories = await repo.findRatingHistoriesByMatchId(matchId, tx);
  return new Map(histories.map(({ teamId, ratingBefore, ratingAfter, ratingChange }) => [
    teamId,
    { ratingBefore, ratingAfter, ratingChange },
  ]));
}
