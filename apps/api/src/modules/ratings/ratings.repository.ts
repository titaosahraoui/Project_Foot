import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import type { RepositoryContext } from "../../lib/transaction";

export function findRatingByTeamId(teamId: string, db: RepositoryContext = prisma) {
  return db.teamRating.findUnique({
    where: { teamId },
  });
}

export function findRatingsByTeamIds(teamIds: string[], db: RepositoryContext = prisma) {
  if (teamIds.length === 0) return Promise.resolve([]);
  return db.teamRating.findMany({
    where: { teamId: { in: teamIds } },
  });
}

export function createInitialRating(teamId: string, db: RepositoryContext = prisma) {
  return db.teamRating.create({
    data: {
      teamId,
      rating: 1000,
      matchesPlayed: 0,
      wins: 0,
      draws: 0,
      losses: 0,
    },
  });
}

export interface LockedTeamRating {
  teamId: string;
  rating: number;
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  division: number | null;
}

export async function lockTeamRating(
  teamId: string,
  db: RepositoryContext = prisma,
): Promise<LockedTeamRating> {
  const rows = await db.$queryRaw<LockedTeamRating[]>`
    SELECT "teamId", rating, "matchesPlayed", wins, draws, losses, division
    FROM team_ratings
    WHERE "teamId" = ${teamId}
    FOR UPDATE
  `;
  if (rows[0]) {
    return rows[0];
  }

  // If row did not exist yet, create or upsert it
  await db.teamRating.upsert({
    where: { teamId },
    create: {
      teamId,
      rating: 1000,
      matchesPlayed: 0,
      wins: 0,
      draws: 0,
      losses: 0,
    },
    update: {},
  });

  const record = await db.teamRating.findUnique({ where: { teamId } });
  return (
    record ?? {
      teamId,
      rating: 1000,
      matchesPlayed: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      division: null,
    }
  );
}

export function updateTeamCompetitiveRecord(
  teamId: string,
  data: {
    rating: number;
    matchesPlayed: number;
    wins: number;
    draws: number;
    losses: number;
    division: number;
  },
  db: RepositoryContext = prisma,
) {
  return db.teamRating.update({
    where: { teamId },
    data: {
      rating: data.rating,
      matchesPlayed: data.matchesPlayed,
      wins: data.wins,
      draws: data.draws,
      losses: data.losses,
      division: data.division,
    },
  });
}

// ---------------------------------------------------------------------------
// Player Ratings (Spec 17)
// ---------------------------------------------------------------------------

export interface PlayerRatingRow {
  userId: string;
  rating: number;
  matchesPlayed: number;
  division: number | null;
}

export interface SeenPlayerRatingRow extends PlayerRatingRow {
  /** How many of their rated matches the Player has seen the result of. */
  seenMatches: number;
}

/**
 * Locks each Player's rating until the transaction ends, creating the missing ones first.
 * Always in id order, so two results that share Players wait for each other, never deadlock.
 */
export async function lockPlayerRatings(
  userIds: string[],
  db: RepositoryContext,
): Promise<PlayerRatingRow[]> {
  if (userIds.length === 0) return [];
  const sorted = [...userIds].sort();
  await db.playerRating.createMany({
    data: sorted.map((userId) => ({ userId })),
    skipDuplicates: true,
  });
  return db.$queryRaw<PlayerRatingRow[]>`
    SELECT "userId", rating, "matchesPlayed", division
    FROM player_ratings
    WHERE "userId" IN (${Prisma.join(sorted)})
    ORDER BY "userId"
    FOR UPDATE
  `;
}

export function findPlayerRatings(
  userIds: string[],
  db: RepositoryContext = prisma,
): Promise<PlayerRatingRow[]> {
  if (userIds.length === 0) return Promise.resolve([]);
  return db.playerRating.findMany({
    where: { userId: { in: userIds } },
    select: { userId: true, rating: true, matchesPlayed: true, division: true },
  });
}

/** Stops every other change to Player ratings until the transaction ends. Reads go on. */
export async function lockPlayerRatingsTable(tx: RepositoryContext): Promise<void> {
  await tx.$executeRaw`LOCK TABLE player_ratings IN SHARE ROW EXCLUSIVE MODE`;
}

/** Each Team's Elo before each match, in the order the matches were rated. */
export function findRatingHistoriesInOrder(db: RepositoryContext = prisma) {
  return db.ratingHistory.findMany({
    select: { matchId: true, teamId: true, ratingBefore: true, createdAt: true },
    orderBy: [{ createdAt: "asc" }, { matchId: "asc" }],
  });
}

export async function replaceAllPlayerRatings(
  ratings: SeenPlayerRatingRow[],
  histories: Prisma.PlayerRatingHistoryCreateManyInput[],
  tx: RepositoryContext,
): Promise<void> {
  await tx.playerRatingHistory.deleteMany();
  await tx.playerRating.deleteMany();
  await tx.playerRating.createMany({ data: ratings });
  await tx.playerRatingHistory.createMany({ data: histories });
}

export function findPlayerRatingHistory(
  matchId: string,
  userId: string,
  db: RepositoryContext = prisma,
) {
  return db.playerRatingHistory.findUnique({
    where: { matchId_userId: { matchId, userId } },
    select: {
      teamId: true,
      matchNumber: true,
      ratingChange: true,
      ratingAfter: true,
      divisionBefore: true,
      divisionAfter: true,
    },
  });
}

export function findSeenPlayerRating(
  userId: string,
  db: RepositoryContext = prisma,
): Promise<SeenPlayerRatingRow | null> {
  return db.playerRating.findUnique({
    where: { userId },
    select: { userId: true, rating: true, matchesPlayed: true, division: true, seenMatches: true },
  });
}

/** A Player's rated matches from one match number to another, both included, in order. */
export function findPlayerRatingHistories(
  userId: string,
  { from, to }: { from: number; to: number },
  db: RepositoryContext = prisma,
) {
  return db.playerRatingHistory.findMany({
    where: { userId, matchNumber: { gte: from, lte: to } },
    orderBy: { matchNumber: "asc" },
    select: {
      matchId: true,
      matchNumber: true,
      ratingAfter: true,
      divisionBefore: true,
      divisionAfter: true,
    },
  });
}

/** The Teams and score of a match that rated the Player. */
export async function findRatedMatchResult(
  matchId: string,
  userId: string,
  db: RepositoryContext = prisma,
) {
  const team = { select: { id: true, name: true, logoUrl: true } };
  const history = await db.playerRatingHistory.findUnique({
    where: { matchId_userId: { matchId, userId } },
    select: {
      match: {
        select: {
          id: true,
          homeTeam: team,
          awayTeam: team,
          result: { select: { homeScore: true, awayScore: true } },
        },
      },
    },
  });
  return history?.match ?? null;
}

/** Raises `seenMatches` in one statement, so calls that race can't lower it or pass the matches played. */
export async function raiseSeenMatches(
  userId: string,
  matchNumber: number,
  db: RepositoryContext = prisma,
): Promise<void> {
  await db.$executeRaw`
    UPDATE player_ratings
    SET "seenMatches" = GREATEST("seenMatches", LEAST(${matchNumber}::int, "matchesPlayed"))
    WHERE "userId" = ${userId}
  `;
}

export function updatePlayerRating(
  { userId, ...data }: PlayerRatingRow,
  db: RepositoryContext = prisma,
) {
  return db.playerRating.update({ where: { userId }, data });
}

export function createPlayerRatingHistories(
  data: Prisma.PlayerRatingHistoryCreateManyInput[],
  db: RepositoryContext = prisma,
) {
  return db.playerRatingHistory.createMany({ data });
}

// ---------------------------------------------------------------------------
// Rating History Repository Methods (M12-T02)
// ---------------------------------------------------------------------------

export interface CreateRatingHistoryData {
  teamId: string;
  opponentTeamId: string;
  matchId: string;
  ratingBefore: number;
  expectedScore: number | string | Prisma.Decimal;
  actualScore: number | string | Prisma.Decimal;
  ratingChange: number;
  ratingAfter: number;
  createdAt?: Date;
}

export function createRatingHistory(
  data: CreateRatingHistoryData,
  db: RepositoryContext = prisma,
) {
  return db.ratingHistory.create({
    data: {
      teamId: data.teamId,
      opponentTeamId: data.opponentTeamId,
      matchId: data.matchId,
      ratingBefore: data.ratingBefore,
      expectedScore: data.expectedScore,
      actualScore: data.actualScore,
      ratingChange: data.ratingChange,
      ratingAfter: data.ratingAfter,
      createdAt: data.createdAt,
    },
  });
}

export function createRatingHistories(
  items: CreateRatingHistoryData[],
  db: RepositoryContext = prisma,
) {
  return db.ratingHistory.createMany({
    data: items.map((data) => ({
      teamId: data.teamId,
      opponentTeamId: data.opponentTeamId,
      matchId: data.matchId,
      ratingBefore: data.ratingBefore,
      expectedScore: data.expectedScore,
      actualScore: data.actualScore,
      ratingChange: data.ratingChange,
      ratingAfter: data.ratingAfter,
      createdAt: data.createdAt,
    })),
  });
}

export function findRatingHistoryByMatchAndTeam(
  matchId: string,
  teamId: string,
  db: RepositoryContext = prisma,
) {
  return db.ratingHistory.findUnique({
    where: {
      matchId_teamId: {
        matchId,
        teamId,
      },
    },
    include: {
      team: { select: { id: true, name: true, logoUrl: true } },
      opponentTeam: { select: { id: true, name: true, logoUrl: true } },
    },
  });
}

export function findRatingHistoriesByMatchId(
  matchId: string,
  db: RepositoryContext = prisma,
) {
  return db.ratingHistory.findMany({
    where: { matchId },
    orderBy: { createdAt: "asc" },
    include: {
      team: { select: { id: true, name: true, logoUrl: true } },
      opponentTeam: { select: { id: true, name: true, logoUrl: true } },
    },
  });
}

export function findRatingHistoriesByTeamId(
  teamId: string,
  options?: { skip?: number; take?: number },
  db: RepositoryContext = prisma,
) {
  return db.ratingHistory.findMany({
    where: { teamId },
    orderBy: { createdAt: "desc" },
    skip: options?.skip,
    take: options?.take,
    include: {
      opponentTeam: { select: { id: true, name: true, logoUrl: true } },
      match: {
        select: {
          id: true,
          result: {
            select: {
              homeScore: true,
              awayScore: true,
              verificationMethod: true,
            },
          },
        },
      },
    },
  });
}

export function countRatingHistoriesByTeamId(
  teamId: string,
  db: RepositoryContext = prisma,
) {
  return db.ratingHistory.count({
    where: { teamId },
  });
}

// ---------------------------------------------------------------------------
// Standings & Leaderboard Repository Methods (M12-T04)
// ---------------------------------------------------------------------------

export function findTeamForRating(teamId: string, db: RepositoryContext = prisma) {
  return db.team.findUnique({
    where: { id: teamId },
    select: { id: true, name: true, status: true },
  });
}

export interface LeaderboardQueryOptions {
  area?: string;
  skip?: number;
  take?: number;
}

export function buildLeaderboardWhere(area?: string): Prisma.TeamRatingWhereInput {
  const isAlgiers = !area || area.trim().toLowerCase() === "algiers";
  if (isAlgiers) {
    return {
      matchesPlayed: { gt: 0 },
      team: {
        status: "ACTIVE",
        OR: [
          { lat: null },
          {
            lat: { gte: 36.4, lte: 37.1 },
            lng: { gte: 2.5, lte: 3.6 },
          },
        ],
      },
    };
  }
  if (area?.trim().toLowerCase() === "oran") {
    return {
      matchesPlayed: { gt: 0 },
      team: {
        status: "ACTIVE",
        lat: { gte: 35.4, lte: 36.0 },
        lng: { gte: -0.9, lte: -0.3 },
      },
    };
  }
  return {
    teamId: "unrecognized_area_no_match",
  };
}

export function findLeaderboardEntries(
  options: LeaderboardQueryOptions,
  db: RepositoryContext = prisma,
) {
  const where = buildLeaderboardWhere(options.area);
  return db.teamRating.findMany({
    where,
    orderBy: [
      { rating: "desc" },
      { wins: "desc" },
      { teamId: "asc" },
    ],
    skip: options.skip,
    take: options.take,
    include: {
      team: {
        select: {
          id: true,
          name: true,
          logoUrl: true,
          lat: true,
          lng: true,
          _count: {
            select: {
              members: {
                where: { status: "ACTIVE" },
              },
            },
          },
        },
      },
    },
  });
}

export function countLeaderboardEntries(
  options: { area?: string },
  db: RepositoryContext = prisma,
) {
  const where = buildLeaderboardWhere(options.area);
  return db.teamRating.count({ where });
}

export async function findAlgiersRank(
  teamId: string,
  db: RepositoryContext = prisma,
) {
  const where = buildLeaderboardWhere("algiers");
  const [team, rankedTeamsCount] = await Promise.all([
    db.teamRating.findFirst({ where: { AND: [where, { teamId }] } }),
    countLeaderboardEntries({ area: "algiers" }, db),
  ]);
  if (!team) return { rank: null, rankedTeamsCount };

  const ahead = await db.teamRating.count({
    where: {
      AND: [
        where,
        {
          OR: [
            { rating: { gt: team.rating } },
            { rating: team.rating, wins: { gt: team.wins } },
            { rating: team.rating, wins: team.wins, teamId: { lt: teamId } },
          ],
        },
      ],
    },
  });
  return { rank: ahead + 1, rankedTeamsCount };
}

// ---------------------------------------------------------------------------
// Match Rating History Invariant Queries (M12-T06)
// ---------------------------------------------------------------------------

export interface VerifiedMatchRatingInvariantRecord {
  matchId: string;
  status: string;
  historyCount: number;
  teamIds: string[];
}

export async function findVerifiedMatchesRatingHistoryCounts(
  matchId?: string,
  db: RepositoryContext = prisma,
): Promise<VerifiedMatchRatingInvariantRecord[]> {
  const matches = await db.match.findMany({
    where: {
      status: "VERIFIED",
      ...(matchId ? { id: matchId } : {}),
    },
    select: {
      id: true,
      status: true,
      ratingHistories: {
        select: {
          teamId: true,
        },
      },
    },
    orderBy: { id: "asc" },
  });

  return matches.map((m: any) => ({
    matchId: m.id,
    status: m.status,
    historyCount: m.ratingHistories.length,
    teamIds: m.ratingHistories.map((rh: any) => rh.teamId),
  }));
}

