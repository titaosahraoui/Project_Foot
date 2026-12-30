import type { Prisma } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import type { RepositoryContext } from "../../../lib/transaction";

/** Those on the Pitches that take any time in from..to. */
export interface InsightsFilter {
  pitchIds: string[];
  from: Date;
  to: Date;
}

const takingTimeIn = ({ pitchIds, from, to }: InsightsFilter) => ({
  pitchId: { in: pitchIds },
  startAt: { lt: to },
  endAt: { gt: from },
});

const sharedSelect = {
  id: true,
  pitchId: true,
  startAt: true,
  endAt: true,
  priceAmountMinor: true,
  format: true,
  paymentStatus: true,
} satisfies Prisma.BookingSelect & Prisma.DirectBookingSelect;

/** In every state, because a request that wasn't confirmed is a number too. Also those of tournament matches. */
export function findBookings(filter: InsightsFilter, db: RepositoryContext = prisma) {
  return db.booking.findMany({
    where: takingTimeIn(filter),
    select: {
      ...sharedSelect,
      status: true,
      createdAt: true,
      confirmedAt: true,
      declinedAt: true,
      tournamentMatchId: true,
    },
  });
}

export function findDirectBookings(filter: InsightsFilter, db: RepositoryContext = prisma) {
  return db.directBooking.findMany({
    where: takingTimeIn(filter),
    select: { ...sharedSelect, status: true },
  });
}

/** The Teams of each Booking, the challenger first. */
export async function findTeamNames(
  bookingIds: string[],
  db: RepositoryContext = prisma,
): Promise<Map<string, [string, string]>> {
  const name = { select: { name: true } };
  const bookings = await db.booking.findMany({
    where: { id: { in: bookingIds } },
    select: { id: true, challengerTeam: name, opponentTeam: name },
  });
  return new Map(bookings.map((b) => [b.id, [b.challengerTeam.name, b.opponentTeam.name]]));
}

export async function findCustomerNames(
  directBookingIds: string[],
  db: RepositoryContext = prisma,
): Promise<Map<string, string | null>> {
  const directBookings = await db.directBooking.findMany({
    where: { id: { in: directBookingIds } },
    select: { id: true, customerName: true },
  });
  return new Map(directBookings.map((b) => [b.id, b.customerName]));
}
