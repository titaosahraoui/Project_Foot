import type { MatchFormat, Prisma } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import type { RepositoryContext } from "../../../lib/transaction";

export async function createTournamentBooking(
  data: {
    tournamentMatchId: string;
    pitchId: string;
    organizerUserId: string;
    challengerTeamId: string;
    opponentTeamId: string;
    startAt: Date;
    endAt: Date;
    durationMinutes: number;
    format: MatchFormat;
  },
  now: Date,
  db: RepositoryContext,
): Promise<string> {
  const { id } = await db.booking.create({
    data: {
      ...data,
      priceAmountMinor: 0,
      paymentStatus: "WAIVED",
      status: "CONFIRMED",
      confirmedAt: now,
      ownerResponseDeadline: now,
    },
    select: { id: true },
  });
  return id;
}

/** The Booking that holds each match now, by tournament match. */
export async function findTournamentBookings(
  tournamentMatchIds: string[],
  db: RepositoryContext = prisma,
): Promise<Map<string, { bookingId: string; matchId: string }>> {
  const bookings = await db.booking.findMany({
    where: { tournamentMatchId: { in: tournamentMatchIds }, status: "CONFIRMED" },
    select: { id: true, tournamentMatchId: true, match: { select: { id: true } } },
  });
  return new Map(bookings.map((b) => [b.tournamentMatchId!, { bookingId: b.id, matchId: b.match!.id }]));
}

/** The Team of `teamIds` that has a tournament match in from..to, if any. */
export async function findTeamInTournamentMatch(
  { teamIds, from, to }: { teamIds: string[]; from: Date; to: Date },
  db: RepositoryContext,
): Promise<{ name: string } | null> {
  const isPlaying: Prisma.BookingWhereInput = {
    tournamentMatchId: { not: null },
    status: "CONFIRMED",
    startAt: { lt: to },
    endAt: { gt: from },
  };
  return db.team.findFirst({
    where: {
      id: { in: teamIds },
      OR: [{ challengerBookings: { some: isPlaying } }, { opponentBookings: { some: isPlaying } }],
    },
    select: { name: true },
  });
}

/** Both Teams came, and nobody has to answer: the Pitch Owner entered a score. */
export async function createPlayedReport(
  { bookingId, ownerId, teamIds }: { bookingId: string; ownerId: string; teamIds: string[] },
  now: Date,
  db: RepositoryContext,
): Promise<void> {
  await db.bookingOutcomeReport.create({
    data: {
      bookingId,
      ownerId,
      reportedAt: now,
      teamOutcomes: {
        create: teamIds.map((teamId) => ({
          bookingId,
          teamId,
          type: "COMPLETED" as const,
          state: "ACCEPTED" as const,
          responseDeadline: now,
          finalizedAt: now,
        })),
      },
    },
  });
}
