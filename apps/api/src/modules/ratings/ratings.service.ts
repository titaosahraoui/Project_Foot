import type { TeamCompetitiveSummary } from "@footconnect/shared";
import type { RepositoryContext } from "../../lib/transaction";
import * as repo from "./ratings.repository";

export async function getTeamRating(
  teamId: string,
  tx?: RepositoryContext,
): Promise<TeamCompetitiveSummary> {
  const rating = await repo.findRatingByTeamId(teamId, tx);
  if (!rating) {
    return {
      rating: 1000,
      matchesPlayed: 0,
      wins: 0,
      draws: 0,
      losses: 0,
    };
  }
  return {
    rating: rating.rating,
    matchesPlayed: rating.matchesPlayed,
    wins: rating.wins,
    draws: rating.draws,
    losses: rating.losses,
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
  const map = new Map<string, TeamCompetitiveSummary>();
  for (const r of records) {
    map.set(r.teamId, {
      rating: r.rating,
      matchesPlayed: r.matchesPlayed,
      wins: r.wins,
      draws: r.draws,
      losses: r.losses,
    });
  }
  for (const id of teamIds) {
    if (!map.has(id)) {
      map.set(id, {
        rating: 1000,
        matchesPlayed: 0,
        wins: 0,
        draws: 0,
        losses: 0,
      });
    }
  }
  return map;
}

export async function createInitialTeamRating(
  teamId: string,
  tx?: RepositoryContext,
): Promise<TeamCompetitiveSummary> {
  const rating = await repo.createInitialRating(teamId, tx);
  return {
    rating: rating.rating,
    matchesPlayed: rating.matchesPlayed,
    wins: rating.wins,
    draws: rating.draws,
    losses: rating.losses,
  };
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
) {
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
