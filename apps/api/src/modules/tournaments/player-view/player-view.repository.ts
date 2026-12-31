import type { City, Prisma } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { asOpened } from "../tournaments.repository";

const listed = {
  host: { select: { displayName: true } },
  matches: { select: { startAt: true, endAt: true } },
  entries: { select: { teamId: true, state: true } },
} satisfies Prisma.TournamentInclude;

/** Those the Player hosts, or where one of their Teams is in or waits for an answer, unless they ended before `keptSince`. */
export function findTournamentsOfPlayer({ userId, teamIds, keptSince }: { userId: string; teamIds: string[]; keptSince: Date }) {
  return asOpened(
    prisma.tournament.findMany({
      where: {
        OR: [{ hostId: userId }, { entries: { some: { teamId: { in: teamIds }, state: { in: ["ASKED", "ACCEPTED"] } } } }],
        AND: {
          OR: [
            { status: "CANCELLED", cancelledAt: { gt: keptSince } },
            { status: { in: ["OPEN", "DRAWN"] }, matches: { some: { endAt: { gt: keptSince } } } },
          ],
        },
      },
      include: listed,
    }),
  );
}

/** Those in these cities that a Team can still ask to enter. */
export function findOpenTournamentsIn({ cities, now }: { cities: City[]; now: Date }) {
  return asOpened(
    prisma.tournament.findMany({
      where: { city: { in: cities }, status: "OPEN", closesAt: { gt: now } },
      include: listed,
    }),
  );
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
