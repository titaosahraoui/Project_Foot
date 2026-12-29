import type { DirectBooking, Prisma } from "@prisma/client";
import type { ListDirectBookingsQuery } from "@footconnect/shared";
import { prisma } from "../../../lib/prisma";
import type { RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import { isBookingCollisionError } from "../bookings.repository";

/** The caller holds the Pitch's lock and has checked the time. The constraint is the last guard. */
async function refuseOverlap<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (error) {
    if (!isBookingCollisionError(error)) throw error;
    throw new HttpError(409, "Another Direct Booking already has this time", "INVENTORY_CONFLICT");
  }
}

export function createDirectBooking(
  data: Prisma.DirectBookingUncheckedCreateInput,
  db: RepositoryContext,
): Promise<DirectBooking> {
  return refuseOverlap(db.directBooking.create({ data }));
}

export async function createDirectBookings(
  data: Prisma.DirectBookingCreateManyInput[],
  db: RepositoryContext,
): Promise<void> {
  await refuseOverlap(db.directBooking.createMany({ data }));
}

export function findDirectBookingById(
  id: string,
  db: RepositoryContext = prisma,
): Promise<DirectBooking | null> {
  return db.directBooking.findUnique({ where: { id } });
}

/** The booked ones, which are those that occupy their time, overlapping from..to. */
export function findBlockingDirectBookings(
  { pitchIds, from, to, exceptId }: { pitchIds: string[]; from: Date; to: Date; exceptId?: string },
  db: RepositoryContext = prisma,
): Promise<DirectBooking[]> {
  return db.directBooking.findMany({
    where: {
      pitchId: { in: pitchIds },
      status: "BOOKED",
      startAt: { lt: to },
      endAt: { gt: from },
      ...(exceptId && { id: { not: exceptId } }),
    },
    orderBy: { startAt: "asc" },
  });
}

export async function findDirectBookings(
  ownedPitchIds: string[],
  query: ListDirectBookingsQuery,
  db: RepositoryContext = prisma,
): Promise<{ items: DirectBooking[]; total: number }> {
  const where: Prisma.DirectBookingWhereInput = {
    AND: [{ pitchId: { in: ownedPitchIds } }, query.pitchId ? { pitchId: query.pitchId } : {}],
    status: query.status,
    startAt: { lt: new Date(query.to) },
    endAt: { gt: new Date(query.from) },
  };
  const [items, total] = await Promise.all([
    db.directBooking.findMany({
      where,
      orderBy: [{ startAt: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    db.directBooking.count({ where }),
  ]);
  return { items, total };
}

/** Applies `data` only while `where` still holds. Null when it no longer does. */
export async function updateDirectBookingIf(
  id: string,
  where: Prisma.DirectBookingWhereInput,
  data: Prisma.DirectBookingUncheckedUpdateManyInput,
  db: RepositoryContext = prisma,
): Promise<DirectBooking | null> {
  const [updated] = await refuseOverlap(
    db.directBooking.updateManyAndReturn({ where: { AND: [{ id }, where] }, data }),
  );
  return updated ?? null;
}

/** Changes those of a Weekly Booking that are booked and not paid, among those `startAt` covers. */
export async function updateUnpaidWeeklyDates(
  weeklyBookingId: string,
  startAt: Prisma.DateTimeFilter,
  data: Prisma.DirectBookingUncheckedUpdateManyInput,
  db: RepositoryContext,
): Promise<void> {
  await db.directBooking.updateMany({
    where: { weeklyBookingId, startAt, status: "BOOKED", paymentStatus: { not: "PAID_AT_VENUE" } },
    data,
  });
}

export async function eraseCustomerDetails(
  endedBy: Date,
  db: RepositoryContext = prisma,
): Promise<number> {
  const { count } = await db.directBooking.updateMany({
    where: {
      endAt: { lte: endedBy },
      OR: [{ customerName: { not: null } }, { customerPhone: { not: null } }, { note: { not: null } }],
    },
    data: { customerName: null, customerPhone: null, note: null },
  });
  return count;
}
