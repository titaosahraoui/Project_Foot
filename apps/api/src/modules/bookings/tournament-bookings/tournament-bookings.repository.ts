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
): Promise<Map<string, { bookingId: string; matchId: string; bookedAt: Date }>> {
  const bookings = await db.booking.findMany({
    where: { tournamentMatchId: { in: tournamentMatchIds }, status: "CONFIRMED" },
    select: { id: true, tournamentMatchId: true, confirmedAt: true, match: { select: { id: true } } },
  });
  return new Map(
    bookings.map((b) => [b.tournamentMatchId!, { bookingId: b.id, matchId: b.match!.id, bookedAt: b.confirmedAt! }]),
  );
}

export async function moveBooking(
  id: string,
  time: { pitchId: string; startAt: Date; endAt: Date },
  db: RepositoryContext,
): Promise<void> {
  await db.booking.update({ where: { id }, data: time });
}

export interface TournamentCancellation {
  /** Null when FootConnect does it. */
  cancelledByUserId: string | null;
  /** The Team that withdrew, or null when the cancellation is nobody's fault. */
  responsibleTeamId: string | null;
  reason: string;
  /** Who hears of it from a message of the tournament's own, so not once for each match. */
  toldUserIds?: string[];
}

/** Cancels the Bookings that hold these matches now, in one statement. */
export async function cancelTournamentBookings(
  tournamentMatchIds: string[],
  { cancelledByUserId, responsibleTeamId, reason }: TournamentCancellation,
  now: Date,
  db: RepositoryContext,
): Promise<{ id: string; tournamentMatchId: string }[]> {
  const bookings = await db.booking.updateManyAndReturn({
    where: { tournamentMatchId: { in: tournamentMatchIds }, status: "CONFIRMED" },
    data: {
      status: responsibleTeamId ? "CANCELLED_BY_TEAM" : "CANCELLED_BY_OWNER",
      cancelledAt: now,
      cancelledByUserId,
      responsibleTeamId,
      cancellationReason: reason,
    },
    select: { id: true, tournamentMatchId: true },
  });
  return bookings.map(({ id, tournamentMatchId }) => ({ id, tournamentMatchId: tournamentMatchId! }));
}

/** The first tournament match with a Booking on the Pitch in from..to, if any. */
export async function findBookedTournamentMatch(
  { pitchId, from, to }: { pitchId: string; from: Date; to: Date },
  db: RepositoryContext,
): Promise<{ id: string; startAt: Date; endAt: Date } | null> {
  const booking = await db.booking.findFirst({
    where: {
      pitchId,
      tournamentMatchId: { not: null },
      status: "CONFIRMED",
      startAt: { lt: to },
      endAt: { gt: from },
    },
    select: { tournamentMatchId: true, startAt: true, endAt: true },
    orderBy: { startAt: "asc" },
  });
  return booking && { id: booking.tournamentMatchId!, startAt: booking.startAt, endAt: booking.endAt };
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

export interface TournamentAttendance {
  bookingId: string;
  ownerId: string;
  teamIds: string[];
}

/**
 * Who came, once per Booking. A Team that came has nothing to answer. One that didn't has until
 * `respondBy` to dispute it. Returns the outcomes of the absent Teams, or null when somebody said
 * who came before.
 */
export async function createAttendanceReport(
  { bookingId, ownerId, teamIds }: TournamentAttendance,
  { absentTeamIds, excused, respondBy }: { absentTeamIds: string[]; excused: boolean; respondBy: Date },
  now: Date,
  db: RepositoryContext,
): Promise<{ id: string; teamId: string }[] | null> {
  if (await db.bookingOutcomeReport.findUnique({ where: { bookingId }, select: { id: true } })) return null;
  const { teamOutcomes } = await db.bookingOutcomeReport.create({
    data: {
      bookingId,
      ownerId,
      reportedAt: now,
      teamOutcomes: {
        create: teamIds.map((teamId) => ({
          bookingId,
          teamId,
          ...(absentTeamIds.includes(teamId)
            ? { type: "NO_SHOW" as const, state: "PENDING_RESPONSE" as const, excused, responseDeadline: respondBy }
            : { type: "COMPLETED" as const, state: "ACCEPTED" as const, responseDeadline: now, finalizedAt: now }),
        })),
      },
    },
    select: { teamOutcomes: { where: { type: "NO_SHOW" }, select: { id: true, teamId: true } } },
  });
  return teamOutcomes;
}
