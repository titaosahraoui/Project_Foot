import type { Prisma } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import type { RepositoryContext } from "../../../lib/transaction";

/** The dates left at `now`: booked, and not started. */
const datesLeft = (now: Date) =>
  ({ status: "BOOKED", startAt: { gt: now } }) satisfies Prisma.DirectBookingWhereInput;
const withDatesLeft = (now: Date) =>
  ({
    _count: { select: { directBookings: { where: datesLeft(now) } } },
  }) satisfies Prisma.WeeklyBookingInclude;

export type WeeklyBookingRecord = Prisma.WeeklyBookingGetPayload<{
  include: ReturnType<typeof withDatesLeft>;
}>;

export async function createWeeklyBooking(
  data: Prisma.WeeklyBookingUncheckedCreateInput,
  db: RepositoryContext,
): Promise<string> {
  const { id } = await db.weeklyBooking.create({ data, select: { id: true } });
  return id;
}

export function findWeeklyBookingById(
  id: string,
  now: Date,
  db: RepositoryContext = prisma,
): Promise<WeeklyBookingRecord | null> {
  return db.weeklyBooking.findUnique({ where: { id }, include: withDatesLeft(now) });
}

/** Those not stopped that still have a date to come. */
export function findRunningWeeklyBookings(
  pitchIds: string[],
  now: Date,
  db: RepositoryContext = prisma,
): Promise<WeeklyBookingRecord[]> {
  return db.weeklyBooking.findMany({
    where: { pitchId: { in: pitchIds }, stoppedAt: null, directBookings: { some: datesLeft(now) } },
    include: withDatesLeft(now),
    orderBy: [{ endDay: "asc" }, { id: "asc" }],
  });
}

export async function updateWeeklyBooking(
  id: string,
  data: Prisma.WeeklyBookingUncheckedUpdateInput,
  db: RepositoryContext,
): Promise<void> {
  await db.weeklyBooking.update({ where: { id }, data });
}

/** For those whose every date ended by then. */
export async function eraseWeeklyCustomerDetails(
  endedBy: Date,
  db: RepositoryContext = prisma,
): Promise<number> {
  const { count } = await db.weeklyBooking.updateMany({
    where: {
      directBookings: { none: { endAt: { gt: endedBy } } },
      OR: [{ customerName: { not: null } }, { customerPhone: { not: null } }, { note: { not: null } }],
    },
    data: { customerName: null, customerPhone: null, note: null },
  });
  return count;
}
