import type {
  Booking,
  BookingStatus,
  BookingTeamOutcomeType,
  MatchFormat,
  OfflinePaymentStatus,
  Prisma,
} from "@prisma/client";
import { prisma } from "../../lib/prisma";
import type { RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";

export interface CreateBookingData {
  pitchId: string;
  challengeId: string;
  organizerUserId: string;
  challengerTeamId: string;
  opponentTeamId: string;
  startAt: Date;
  endAt: Date;
  priceAmountMinor: number;
  currency?: string;
  gameOptionId?: string | null;
  format?: MatchFormat | null;
  durationMinutes?: number | null;
  status?: BookingStatus;
  paymentStatus?: OfflinePaymentStatus;
  ownerResponseDeadline: Date;
  confirmedAt?: Date | null;
  declinedAt?: Date | null;
  cancelledAt?: Date | null;
  expiresAt?: Date | null;
  cancelledByUserId?: string | null;
  responsibleTeamId?: string | null;
  cancellationReason?: string | null;
  isLateCancellation?: boolean;
}

export interface UpdateBookingData {
  status?: BookingStatus;
  paymentStatus?: OfflinePaymentStatus;
  confirmedAt?: Date | null;
  declinedAt?: Date | null;
  cancelledAt?: Date | null;
  expiresAt?: Date | null;
  cancelledByUserId?: string | null;
  responsibleTeamId?: string | null;
  cancellationReason?: string | null;
  isLateCancellation?: boolean;
}

export interface ListBookingsFilter {
  role?: "organizer" | "captain" | "owner";
  status?: BookingStatus;
  pitchId?: string;
  challengeId?: string;
  teamId?: string;
  userId?: string;
  /** Pitches the viewer owns, from the pitches service. */
  ownedPitchIds?: string[];
  from?: Date;
  to?: Date;
  skip?: number;
  take?: number;
}

export interface FindBlockingBookingRangesFilter {
  pitchId?: string;
  pitchIds?: string[];
  from: Date;
  to: Date;
}

export const bookingInclude = {
  pitch: true,
  challenge: true,
  challengerTeam: {
    include: {
      members: true,
    },
  },
  opponentTeam: {
    include: {
      members: true,
    },
  },
  organizerUser: true,
  match: true,
} satisfies Prisma.BookingInclude;

export type BookingWithRelations = Prisma.BookingGetPayload<{
  include: typeof bookingInclude;
}>;

export function isUserRelatedToBooking(
  booking: BookingWithRelations,
  userId: string,
  viewerOwnsPitch: boolean,
): boolean {
  if (booking.organizerUserId === userId) return true;
  if (viewerOwnsPitch) return true;
  if (
    booking.challengerTeam?.members?.some(
      (m) => m.userId === userId && m.status === "ACTIVE",
    )
  ) {
    return true;
  }
  if (
    booking.opponentTeam?.members?.some(
      (m) => m.userId === userId && m.status === "ACTIVE",
    )
  ) {
    return true;
  }
  return false;
}

export function isBookingCollisionError(err: unknown): boolean {
  if (!err) return false;
  const msg = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string })?.code;
  return (
    code === "23P01" ||
    msg.includes("bookings_pitch_time_exclusion") ||
    msg.includes("exclusion constraint") ||
    msg.includes("violates exclusion constraint") ||
    msg.includes("23P01") ||
    // Two inserts racing for the same slot can deadlock on the exclusion check; Postgres aborts one.
    msg.includes('"40P01"') ||
    (code === "P2010" && msg.includes("exclusion"))
  );
}

export function isBookingChallengeConflictError(err: unknown): boolean {
  if (!err) return false;
  const msg = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string })?.code;
  return (
    code === "23505" ||
    code === "P2002" ||
    msg.includes("bookings_challenge_active_unique") ||
    msg.includes("unique constraint") ||
    msg.includes("Unique constraint failed")
  );
}

export async function createBooking(
  data: CreateBookingData,
  db: RepositoryContext = prisma,
): Promise<Booking> {
  try {
    return await db.booking.create({
      data: {
        pitchId: data.pitchId,
        challengeId: data.challengeId,
        organizerUserId: data.organizerUserId,
        challengerTeamId: data.challengerTeamId,
        opponentTeamId: data.opponentTeamId,
        startAt: data.startAt,
        endAt: data.endAt,
        priceAmountMinor: data.priceAmountMinor,
        currency: data.currency ?? "DZD",
        gameOptionId: data.gameOptionId ?? null,
        format: data.format ?? null,
        durationMinutes: data.durationMinutes ?? null,
        status: data.status ?? "PENDING_OWNER_CONFIRMATION",
        paymentStatus: data.paymentStatus ?? "UNPAID",
        ownerResponseDeadline: data.ownerResponseDeadline,
        confirmedAt: data.confirmedAt ?? null,
        declinedAt: data.declinedAt ?? null,
        cancelledAt: data.cancelledAt ?? null,
        expiresAt: data.expiresAt ?? null,
        cancelledByUserId: data.cancelledByUserId ?? null,
        responsibleTeamId: data.responsibleTeamId ?? null,
        cancellationReason: data.cancellationReason ?? null,
        isLateCancellation: data.isLateCancellation ?? false,
      },
    });
  } catch (err) {
    if (isBookingCollisionError(err)) {
      throw new HttpError(
        409,
        "The requested time slot overlaps with an existing booking on this pitch",
        "INVENTORY_CONFLICT",
      );
    }
    if (isBookingChallengeConflictError(err)) {
      throw new HttpError(
        409,
        "An active booking request already exists for this challenge",
        "STATE_CONFLICT",
      );
    }
    throw err;
  }
}

export function findBookingById(
  id: string,
  db: RepositoryContext = prisma,
): Promise<BookingWithRelations | null> {
  return db.booking.findUnique({
    where: { id },
    include: bookingInclude,
  });
}

export async function lockBooking(id: string, db: RepositoryContext): Promise<void> {
  await db.$queryRaw`SELECT "id" FROM "bookings" WHERE "id" = ${id} FOR UPDATE`;
}

export function findActiveBookingByChallengeId(
  challengeId: string,
  db: RepositoryContext = prisma,
): Promise<Booking | null> {
  return db.booking.findFirst({
    where: {
      challengeId,
      status: { in: ["PENDING_OWNER_CONFIRMATION", "CONFIRMED"] },
    },
  });
}

export async function findChallengeIdsWithBlockingBooking(
  challengeIds: readonly string[],
  db: RepositoryContext = prisma,
): Promise<string[]> {
  if (challengeIds.length === 0) return [];
  const rows = await db.booking.findMany({
    where: {
      challengeId: { in: [...challengeIds] },
      status: { in: ["PENDING_OWNER_CONFIRMATION", "CONFIRMED"] },
    },
    select: { challengeId: true },
    distinct: ["challengeId"],
  });
  return rows.flatMap((row) => row.challengeId ?? []);
}

export function findConflictingBooking(
  pitchId: string,
  startAt: Date,
  endAt: Date,
  db: RepositoryContext = prisma,
): Promise<Booking | null> {
  return db.booking.findFirst({
    where: {
      pitchId,
      status: { in: ["PENDING_OWNER_CONFIRMATION", "CONFIRMED"] },
      startAt: { lt: endAt },
      endAt: { gt: startAt },
    },
  });
}

export function findBookingsByChallengeId(
  challengeId: string,
  db: RepositoryContext = prisma,
): Promise<Booking[]> {
  return db.booking.findMany({
    where: { challengeId },
    orderBy: { createdAt: "desc" },
  });
}

/** Every challenge's Bookings, newest first, for several challenges at once. */
export function findBookingsByChallengeIds(
  challengeIds: string[],
  db: RepositoryContext = prisma,
): Promise<Pick<Booking, "id" | "challengeId" | "status" | "createdAt">[]> {
  if (challengeIds.length === 0) return Promise.resolve([]);
  return db.booking.findMany({
    where: { challengeId: { in: challengeIds } },
    select: { id: true, challengeId: true, status: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
}

export async function findBlockingBookingRanges(
  filter: FindBlockingBookingRangesFilter,
  db: RepositoryContext = prisma,
): Promise<Array<{ pitchId: string; startAt: Date; endAt: Date }>> {
  const pitchIds = filter.pitchIds ?? (filter.pitchId ? [filter.pitchId] : []);
  if (pitchIds.length === 0) return [];

  return db.booking.findMany({
    where: {
      pitchId: { in: pitchIds },
      status: { in: ["PENDING_OWNER_CONFIRMATION", "CONFIRMED"] },
      startAt: { lt: filter.to },
      endAt: { gt: filter.from },
    },
    select: {
      pitchId: true,
      startAt: true,
      endAt: true,
    },
    orderBy: { startAt: "asc" },
  });
}

export async function findBlockingBookings(
  filter: { pitchId: string; from: Date; to: Date },
  db: RepositoryContext = prisma,
): Promise<Booking[]> {
  return db.booking.findMany({
    where: {
      pitchId: filter.pitchId,
      status: { in: ["PENDING_OWNER_CONFIRMATION", "CONFIRMED"] },
      startAt: { lt: filter.to },
      endAt: { gt: filter.from },
    },
    orderBy: { startAt: "asc" },
  });
}

export async function findBookings(
  filter: ListBookingsFilter,
  db: RepositoryContext = prisma,
): Promise<{ items: BookingWithRelations[]; total: number }> {
  // If no viewer userId is provided, return empty set (caller-supplied filters must not grant access)
  if (!filter.userId) {
    return { items: [], total: 0 };
  }

  const conditions: Prisma.BookingWhereInput[] = [];

  // Enforce viewer scope based on role or default relationship
  if (filter.role === "organizer") {
    conditions.push({ organizerUserId: filter.userId });
  } else if (filter.role === "owner") {
    conditions.push({ pitchId: { in: filter.ownedPitchIds ?? [] } });
  } else if (filter.role === "captain") {
    conditions.push({
      OR: [
        {
          challengerTeam: {
            members: {
              some: {
                userId: filter.userId,
                role: "CAPTAIN",
                status: "ACTIVE",
              },
            },
          },
        },
        {
          opponentTeam: {
            members: {
              some: {
                userId: filter.userId,
                role: "CAPTAIN",
                status: "ACTIVE",
              },
            },
          },
        },
      ],
    });
  } else {
    // Default: any booking where viewer is owner, organizer, or active team member
    conditions.push({
      OR: [
        { pitchId: { in: filter.ownedPitchIds ?? [] } },
        { organizerUserId: filter.userId },
        {
          challengerTeam: {
            members: {
              some: {
                userId: filter.userId,
                status: "ACTIVE",
              },
            },
          },
        },
        {
          opponentTeam: {
            members: {
              some: {
                userId: filter.userId,
                status: "ACTIVE",
              },
            },
          },
        },
      ],
    });
  }

  // Caller-supplied narrowing filters
  if (filter.status) {
    conditions.push({ status: filter.status });
  }
  if (filter.pitchId) {
    conditions.push({ pitchId: filter.pitchId });
  }
  if (filter.challengeId) {
    conditions.push({ challengeId: filter.challengeId });
  }
  if (filter.teamId) {
    conditions.push({
      OR: [
        { challengerTeamId: filter.teamId },
        { opponentTeamId: filter.teamId },
      ],
    });
  }
  if (filter.from && filter.to) {
    conditions.push({
      startAt: { lt: filter.to },
      endAt: { gt: filter.from },
    });
  }

  const where: Prisma.BookingWhereInput = {
    AND: conditions,
  };

  const orderBy: Prisma.BookingOrderByWithRelationInput =
    filter.status === "PENDING_OWNER_CONFIRMATION"
      ? { ownerResponseDeadline: "asc" }
      : filter.from && filter.to
        ? { startAt: "asc" }
        : { createdAt: "desc" };

  const [items, total] = await Promise.all([
    db.booking.findMany({
      where,
      include: bookingInclude,
      orderBy,
      skip: filter.skip,
      take: filter.take,
    }),
    db.booking.count({ where }),
  ]);

  return { items, total };
}

export function updateBooking(
  id: string,
  data: UpdateBookingData,
  db: RepositoryContext = prisma,
): Promise<Booking> {
  return db.booking.update({
    where: { id },
    data,
  });
}

/** Compare-and-set: applies `data` only while the Booking is still in `expected`. Returns whether it applied. */
export async function updateBookingIfStatus(
  id: string,
  expected: BookingStatus,
  data: UpdateBookingData,
  db: RepositoryContext = prisma,
): Promise<boolean> {
  const { count } = await db.booking.updateMany({
    where: { id, status: expected },
    data,
  });
  return count === 1;
}

/** Expires every overdue pending Booking in one statement and returns only the rows it changed. */
export function expireDueBookings(
  now: Date = new Date(),
  db: RepositoryContext = prisma,
) {
  return db.booking.updateManyAndReturn({
    where: {
      status: "PENDING_OWNER_CONFIRMATION",
      ownerResponseDeadline: { lte: now },
    },
    data: {
      status: "EXPIRED",
      expiresAt: now,
    },
    select: {
      id: true,
      pitchId: true,
      organizerUserId: true,
      challengerTeamId: true,
      opponentTeamId: true,
      ownerResponseDeadline: true,
    },
  });
}

export const outcomeReportInclude = {
  teamOutcomes: {
    include: {
      dispute: true,
    },
  },
} satisfies Prisma.BookingOutcomeReportInclude;

export type BookingOutcomeReportWithRelations =
  Prisma.BookingOutcomeReportGetPayload<{
    include: typeof outcomeReportInclude;
  }>;

export function findOutcomeReportByBookingId(
  bookingId: string,
  db: RepositoryContext = prisma,
): Promise<BookingOutcomeReportWithRelations | null> {
  return db.bookingOutcomeReport.findUnique({
    where: { bookingId },
    include: outcomeReportInclude,
  });
}

export interface CreateOutcomeReportData {
  bookingId: string;
  ownerId: string;
  reportedAt: Date;
  notes?: string | null;
  outcomes: Array<{
    teamId: string;
    type: BookingTeamOutcomeType;
    responseDeadline: Date;
  }>;
}

export function createOutcomeReport(
  data: CreateOutcomeReportData,
  db: RepositoryContext = prisma,
): Promise<BookingOutcomeReportWithRelations> {
  return db.bookingOutcomeReport.create({
    data: {
      bookingId: data.bookingId,
      ownerId: data.ownerId,
      reportedAt: data.reportedAt,
      notes: data.notes ?? null,
      teamOutcomes: {
        create: data.outcomes.map((o) => ({
          bookingId: data.bookingId,
          teamId: o.teamId,
          type: o.type,
          state: "PENDING_RESPONSE",
          responseDeadline: o.responseDeadline,
        })),
      },
    },
    include: outcomeReportInclude,
  });
}

export const teamOutcomeWithRelationsInclude = {
  report: true,
  dispute: true,
  team: true,
  booking: {
    include: {
      match: {
        include: {
          participants: true,
        },
      },
      challenge: {
        include: {
          challengerAvailability: true,
          opponentAvailability: true,
        },
      },
      challengerTeam: {
        include: {
          members: true,
        },
      },
      opponentTeam: {
        include: {
          members: true,
        },
      },
      pitch: true,
    },
  },
} satisfies Prisma.BookingTeamOutcomeInclude;

export type BookingTeamOutcomeWithRelations =
  Prisma.BookingTeamOutcomeGetPayload<{
    include: typeof teamOutcomeWithRelationsInclude;
  }>;

export function findTeamOutcomeById(
  id: string,
  db: RepositoryContext = prisma,
): Promise<BookingTeamOutcomeWithRelations | null> {
  return db.bookingTeamOutcome.findUnique({
    where: { id },
    include: teamOutcomeWithRelationsInclude,
  });
}

export function updateTeamOutcome(
  id: string,
  data: Prisma.BookingTeamOutcomeUpdateInput,
  db: RepositoryContext = prisma,
): Promise<BookingTeamOutcomeWithRelations> {
  return db.bookingTeamOutcome.update({
    where: { id },
    data,
    include: teamOutcomeWithRelationsInclude,
  });
}

export async function createOutcomeDispute(
  data: {
    teamOutcomeId: string;
    captainId: string;
    reason: string;
    createdAt?: Date;
  },
  db: RepositoryContext = prisma,
): Promise<BookingTeamOutcomeWithRelations> {
  await db.bookingOutcomeDispute.create({
    data: {
      teamOutcomeId: data.teamOutcomeId,
      captainId: data.captainId,
      reason: data.reason,
      status: "OPEN",
      createdAt: data.createdAt ?? new Date(),
    },
  });

  return db.bookingTeamOutcome.update({
    where: { id: data.teamOutcomeId },
    data: {
      state: "DISPUTED",
    },
    include: teamOutcomeWithRelationsInclude,
  });
}

export interface DuePendingTeamOutcomeSummary {
  id: string;
  teamId: string;
}

export function findDuePendingTeamOutcomes(
  now: Date,
  db: RepositoryContext = prisma,
): Promise<DuePendingTeamOutcomeSummary[]> {
  return db.bookingTeamOutcome.findMany({
    where: {
      state: "PENDING_RESPONSE",
      responseDeadline: {
        lte: now,
      },
    },
    select: {
      id: true,
      teamId: true,
    },
  });
}

export function markTeamOutcomesAccepted(
  ids: string[],
  finalizedAt: Date,
  db: RepositoryContext = prisma,
) {
  return db.bookingTeamOutcome.updateMany({
    where: {
      id: { in: ids },
      state: "PENDING_RESPONSE",
    },
    data: {
      state: "ACCEPTED",
      finalizedAt,
    },
  });
}

export function findTeamOutcomesByTeamId(
  teamId: string,
  db: RepositoryContext = prisma,
) {
  return db.bookingTeamOutcome.findMany({
    where: { teamId },
    include: {
      dispute: true,
    },
    orderBy: {
      createdAt: "asc",
    },
  });
}

export interface UpsertTeamReliabilityData {
  teamId: string;
  completed: number;
  lateCancellations: number;
  noShows: number;
  resolvedCount: number;
  earnedQuarterPoints: number;
  percentage: number | null;
}

/** Held until the transaction ends. */
export async function lockTeamReliability(teamId: string, db: RepositoryContext): Promise<void> {
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`team-reliability:${teamId}`}, 0))`;
}

export function upsertTeamReliability(
  data: UpsertTeamReliabilityData,
  db: RepositoryContext = prisma,
) {
  return db.teamReliability.upsert({
    where: { teamId: data.teamId },
    create: {
      teamId: data.teamId,
      completed: data.completed,
      lateCancellations: data.lateCancellations,
      noShows: data.noShows,
      resolvedCount: data.resolvedCount,
      earnedQuarterPoints: data.earnedQuarterPoints,
      percentage: data.percentage,
    },
    update: {
      completed: data.completed,
      lateCancellations: data.lateCancellations,
      noShows: data.noShows,
      resolvedCount: data.resolvedCount,
      earnedQuarterPoints: data.earnedQuarterPoints,
      percentage: data.percentage,
    },
  });
}

export function findTeamReliability(
  teamId: string,
  db: RepositoryContext = prisma,
) {
  return db.teamReliability.findUnique({
    where: { teamId },
  });
}

export function findTeamReliabilitiesByTeamIds(
  teamIds: string[],
  db: RepositoryContext = prisma,
) {
  if (teamIds.length === 0) return Promise.resolve([]);
  return db.teamReliability.findMany({
    where: { teamId: { in: teamIds } },
  });
}

export function findPendingOwnerReportBookings(
  pitchIds: string[],
  db: RepositoryContext = prisma,
) {
  return db.booking.findMany({
    where: {
      pitchId: { in: pitchIds },
      status: { in: ["CONFIRMED", "CANCELLED_BY_OWNER", "CANCELLED_BY_TEAM"] },
      outcomeReport: null,
      tournamentMatchId: null,
    },
    include: {
      pitch: true,
      challengerTeam: true,
      opponentTeam: true,
    },
    orderBy: {
      endAt: "desc",
    },
  });
}

/**
 * Outcomes still awaiting a response, before their deadline, for which `captainId`
 * is the designated Captain. Mirrors the rule in `getDesignatedMatchCaptainId`:
 * the Match snapshot decides; a Booking with no Match falls back to the organizer
 * (challenger side) or the opponent Availability creator (opponent side).
 * Raw SQL because Prisma cannot compare an outcome's teamId to a participant's teamId.
 */
export async function findPendingCaptainOutcomes(
  captainId: string,
  now: Date,
  db: RepositoryContext = prisma,
) {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT o."id"
    FROM "booking_team_outcomes" o
    JOIN "bookings" b ON b."id" = o."bookingId"
    LEFT JOIN "matches" m ON m."bookingId" = b."id"
    LEFT JOIN "match_challenges" c ON c."id" = b."challengeId"
    LEFT JOIN "team_availabilities" oa ON oa."id" = c."opponentAvailabilityId"
    WHERE o."state" = 'PENDING_RESPONSE'
      AND o."responseDeadline" >= ${now}
      AND COALESCE(
        (SELECT p."captainId" FROM "match_participants" p
          WHERE p."matchId" = m."id" AND p."teamId" = o."teamId"),
        CASE
          WHEN m."homeTeamId" = o."teamId" THEN m."homeCaptainId"
          WHEN m."awayTeamId" = o."teamId" THEN m."awayCaptainId"
        END,
        CASE
          WHEN b."challengerTeamId" = o."teamId" THEN b."organizerUserId"
          WHEN b."opponentTeamId" = o."teamId" THEN oa."createdById"
        END
      ) = ${captainId}`;
  return db.bookingTeamOutcome.findMany({
    where: { id: { in: rows.map((r) => r.id) } },
    include: teamOutcomeWithRelationsInclude,
    orderBy: {
      responseDeadline: "asc",
    },
  });
}

export function findOpenDisputes(db: RepositoryContext = prisma) {
  return db.bookingOutcomeDispute.findMany({
    where: {
      status: "OPEN",
    },
    include: {
      teamOutcome: {
        include: {
          team: true,
          booking: {
            include: {
              pitch: true,
              challengerTeam: true,
              opponentTeam: true,
            },
          },
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

export function findPendingOwnerBookings(
  pitchIds: string[],
  db: RepositoryContext = prisma,
) {
  return db.booking.findMany({
    where: {
      pitchId: { in: pitchIds },
      status: "PENDING_OWNER_CONFIRMATION",
    },
    include: {
      pitch: true,
      challengerTeam: true,
      opponentTeam: true,
      challenge: true,
      organizerUser: true,
    },
    orderBy: {
      ownerResponseDeadline: "asc",
    },
  });
}

export function findOpenDisputesForOwner(
  pitchIds: string[],
  db: RepositoryContext = prisma,
) {
  return db.bookingOutcomeDispute.findMany({
    where: {
      status: "OPEN",
      teamOutcome: {
        booking: {
          pitchId: { in: pitchIds },
        },
      },
    },
    include: {
      captain: true,
      teamOutcome: {
        include: {
          team: true,
          booking: {
            include: {
              pitch: true,
              challengerTeam: true,
              opponentTeam: true,
            },
          },
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

// ---------------------------------------------------------------------------
// Reconciliation Queries (M13-T03)
// ---------------------------------------------------------------------------

export function findActiveBookingsForReconciliation(
  db: RepositoryContext = prisma,
): Promise<Array<{ id: string; createdAt: Date; ownerResponseDeadline: Date }>> {
  return db.booking.findMany({
    where: {
      status: "PENDING_OWNER_CONFIRMATION",
    },
    select: {
      id: true,
      createdAt: true,
      ownerResponseDeadline: true,
    },
    orderBy: { id: "asc" },
  });
}

export function findActiveOutcomesForReconciliation(
  db: RepositoryContext = prisma,
): Promise<Array<{ id: string; responseDeadline: Date }>> {
  return db.bookingTeamOutcome.findMany({
    where: {
      state: "PENDING_RESPONSE",
    },
    select: {
      id: true,
      responseDeadline: true,
    },
    orderBy: { id: "asc" },
  });
}

// ---- A deleted account (Spec 20) ----

/**
 * The Team's Bookings whose time isn't over, waiting for the Pitch Owner or confirmed. Locked
 * until the transaction ends, so none is confirmed for the old Captain meanwhile.
 */
export async function lockUnfinishedBookingsOfTeam(
  teamId: string,
  now: Date,
  db: RepositoryContext,
): Promise<string[]> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "bookings"
    WHERE ("challengerTeamId" = ${teamId} OR "opponentTeamId" = ${teamId})
      AND "status" IN ('PENDING_OWNER_CONFIRMATION', 'CONFIRMED')
      AND "endAt" > ${now}
    ORDER BY "id"
    FOR UPDATE
  `;
  return rows.map((row) => row.id);
}

/** Bookings the Player organised for the Team that still need, or may still need, its Captain. */
export async function reassignUnfinishedBookings(
  teamId: string,
  fromUserId: string,
  toUserId: string,
  db: RepositoryContext,
): Promise<void> {
  await db.booking.updateMany({
    where: {
      challengerTeamId: teamId,
      organizerUserId: fromUserId,
      status: { notIn: ["DECLINED", "EXPIRED"] },
      OR: [
        { outcomeReport: null },
        { teamOutcomes: { some: { teamId, state: "PENDING_RESPONSE" } } },
      ],
    },
    data: { organizerUserId: toUserId },
  });
}

export async function eraseBookingTexts(
  userId: string,
  erasedText: string,
  db: RepositoryContext,
): Promise<void> {
  await db.booking.updateMany({
    where: { cancelledByUserId: userId, cancellationReason: { not: null } },
    data: { cancellationReason: null },
  });
  // An Admin still needs the reason of an open dispute. Resolving it erases it.
  await db.bookingOutcomeDispute.updateMany({
    where: { captainId: userId, status: "RESOLVED" },
    data: { reason: erasedText },
  });
}
