import type { MatchFormat } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import type { RepositoryContext } from "../../../lib/transaction";

/** Confirmed at once, in one insert. Returns the id of each by tournament match. */
export async function createTournamentBookings(
  matches: {
    tournamentMatchId: string;
    pitchId: string;
    organizerUserId: string;
    challengerTeamId: string;
    opponentTeamId: string;
    startAt: Date;
    endAt: Date;
    durationMinutes: number;
    format: MatchFormat;
  }[],
  now: Date,
  db: RepositoryContext,
): Promise<Map<string, string>> {
  const bookings = await db.booking.createManyAndReturn({
    data: matches.map((match) => ({
      ...match,
      priceAmountMinor: 0,
      paymentStatus: "WAIVED" as const,
      status: "CONFIRMED" as const,
      confirmedAt: now,
      ownerResponseDeadline: now,
    })),
    select: { id: true, tournamentMatchId: true },
  });
  return new Map(bookings.map((booking) => [booking.tournamentMatchId!, booking.id]));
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

/** Cancels the Bookings that hold these matches now, in one statement. */
export async function cancelTournamentBookings(
  tournamentMatchIds: string[],
  { cancelledByUserId, reason }: { cancelledByUserId: string; reason: string },
  now: Date,
  db: RepositoryContext,
): Promise<{ id: string; tournamentMatchId: string }[]> {
  const bookings = await db.booking.updateManyAndReturn({
    where: { tournamentMatchId: { in: tournamentMatchIds }, status: "CONFIRMED" },
    data: { status: "CANCELLED_BY_OWNER", cancelledAt: now, cancelledByUserId, cancellationReason: reason },
    select: { id: true, tournamentMatchId: true },
  });
  return bookings.map(({ id, tournamentMatchId }) => ({ id, tournamentMatchId: tournamentMatchId! }));
}

/** The Team of `teamIds` that has a tournament match in from..to, if any. */
export async function findTeamInTournamentMatch(
  { teamIds, from, to }: { teamIds: string[]; from: Date; to: Date },
  db: RepositoryContext,
): Promise<{ name: string } | null> {
  const team = { select: { id: true, name: true } };
  const booking = await db.booking.findFirst({
    where: {
      tournamentMatchId: { not: null },
      status: "CONFIRMED",
      startAt: { lt: to },
      endAt: { gt: from },
      OR: [{ challengerTeamId: { in: teamIds } }, { opponentTeamId: { in: teamIds } }],
    },
    select: { challengerTeam: team, opponentTeam: team },
  });
  if (!booking) return null;
  return teamIds.includes(booking.challengerTeam.id) ? booking.challengerTeam : booking.opponentTeam;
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
