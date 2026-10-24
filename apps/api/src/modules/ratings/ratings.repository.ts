import type { Prisma } from "@prisma/client";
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
