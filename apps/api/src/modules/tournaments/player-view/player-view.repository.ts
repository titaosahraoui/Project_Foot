import type { City, Prisma } from "@prisma/client";
import { prisma } from "../../../lib/prisma";

const listed = {
  matches: { select: { startAt: true, endAt: true } },
  entries: { select: { teamId: true, state: true } },
} satisfies Prisma.TournamentInclude;

/** Those where one of the Teams is in or waits for an answer, unless they ended before `keptSince`. */
export function findTournamentsOfTeams({ teamIds, keptSince }: { teamIds: string[]; keptSince: Date }) {
  return prisma.tournament.findMany({
    where: {
      entries: { some: { teamId: { in: teamIds }, state: { in: ["ASKED", "ACCEPTED"] } } },
      OR: [
        { status: "CANCELLED", cancelledAt: { gt: keptSince } },
        { status: { not: "CANCELLED" }, matches: { some: { endAt: { gt: keptSince } } } },
      ],
    },
    include: listed,
  });
}

/** Those in these cities with a match still to end. */
export function findCurrentTournamentsIn({ cities, now }: { cities: City[]; now: Date }) {
  return prisma.tournament.findMany({
    where: { city: { in: cities }, status: { not: "CANCELLED" }, matches: { some: { endAt: { gt: now } } } },
    include: listed,
  });
}

/** The finals a Team has played, the latest first. */
export function findFinalsOf(teamId: string) {
  return prisma.tournamentMatch.findMany({
    where: {
      stage: "FINAL",
      homeScore: { not: null },
      OR: [{ homeTeamId: teamId }, { awayTeamId: teamId }],
      tournament: { status: { not: "CANCELLED" } },
    },
    include: { tournament: { select: { id: true, name: true } } },
    orderBy: { startAt: "desc" },
  });
}
