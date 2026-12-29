import type {
  AvailabilityStatus,
  ChallengeStatus,
  City,
  MatchChallenge,
  MatchFormat,
  Prisma,
  TeamAvailability,
} from "@prisma/client";
import { prisma } from "../../lib/prisma";
import type { RepositoryContext } from "../../lib/transaction";

// Private to the matchmaking module: only the team_availabilities table is
// accessed here. Other modules must go through matchmaking.service.

export interface CreateAvailabilityRecord {
  teamId: string;
  createdById: string;
  startAt: Date;
  endAt: Date;
  format: MatchFormat;
  /** Left out when only an origin was sent. */
  city?: City;
  originLat: number;
  originLng: number;
  /** Omit to use the database default of 10 km. */
  radiusKm?: number;
  /** The Strength range. Omit to use the database default of ±150. */
  eloTolerance?: number;
  message?: string | null;
  expiresAt: Date;
}

export interface UpdateAvailabilityRecord {
  createdById?: string;
  format?: MatchFormat;
  startAt?: Date;
  endAt?: Date;
  city?: City;
  originLat?: number;
  originLng?: number;
  radiusKm?: number;
  eloTolerance?: number;
  message?: string | null;
  status?: AvailabilityStatus;
  expiresAt?: Date;
  matchedAt?: Date | null;
  cancelledAt?: Date | null;
}

export interface ListAvailabilityFilter {
  statuses?: AvailabilityStatus[];
}

export async function acquireTeamAvailabilityLock(
  teamId: string,
  db: RepositoryContext = prisma,
): Promise<void> {
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`team_availability:${teamId}`}))`;
}

export function createAvailability(
  data: CreateAvailabilityRecord,
  db: RepositoryContext = prisma,
): Promise<TeamAvailability> {
  return db.teamAvailability.create({
    data: {
      teamId: data.teamId,
      createdById: data.createdById,
      startAt: data.startAt,
      endAt: data.endAt,
      format: data.format,
      city: data.city,
      originLat: data.originLat,
      originLng: data.originLng,
      radiusKm: data.radiusKm,
      eloTolerance: data.eloTolerance,
      message: data.message ?? null,
      expiresAt: data.expiresAt,
    },
  });
}

export function findAvailabilityById(
  id: string,
  db: RepositoryContext = prisma,
): Promise<TeamAvailability | null> {
  return db.teamAvailability.findUnique({ where: { id } });
}

export function listAvailabilityByTeams(
  teamIds: string[],
  filter: ListAvailabilityFilter = {},
  db: RepositoryContext = prisma,
): Promise<TeamAvailability[]> {
  if (teamIds.length === 0) {
    return Promise.resolve([]);
  }
  const where: Prisma.TeamAvailabilityWhereInput = {
    teamId: { in: teamIds },
  };
  if (filter.statuses) {
    where.status = { in: filter.statuses };
  }
  return db.teamAvailability.findMany({
    where,
    orderBy: [{ startAt: "asc" }, { id: "asc" }],
  });
}

export function updateAvailability(
  id: string,
  data: UpdateAvailabilityRecord,
  db: RepositoryContext = prisma,
): Promise<TeamAvailability> {
  return db.teamAvailability.update({
    where: { id },
    data: {
      ...(data.createdById !== undefined && { createdById: data.createdById }),
      ...(data.format !== undefined && { format: data.format }),
      ...(data.startAt !== undefined && { startAt: data.startAt }),
      ...(data.endAt !== undefined && { endAt: data.endAt }),
      ...(data.city !== undefined && { city: data.city }),
      ...(data.originLat !== undefined && { originLat: data.originLat }),
      ...(data.originLng !== undefined && { originLng: data.originLng }),
      ...(data.radiusKm !== undefined && { radiusKm: data.radiusKm }),
      ...(data.eloTolerance !== undefined && { eloTolerance: data.eloTolerance }),
      ...(data.message !== undefined && { message: data.message }),
      ...(data.status !== undefined && { status: data.status }),
      ...(data.expiresAt !== undefined && { expiresAt: data.expiresAt }),
      ...(data.matchedAt !== undefined && { matchedAt: data.matchedAt }),
      ...(data.cancelledAt !== undefined && { cancelledAt: data.cancelledAt }),
    },
  });
}

export function expireDueAvailabilities(
  now: Date,
  db: RepositoryContext = prisma,
): Promise<{ count: number }> {
  return db.teamAvailability.updateMany({
    where: {
      status: "OPEN",
      OR: [{ endAt: { lte: now } }, { expiresAt: { lte: now } }],
    },
    data: {
      status: "EXPIRED",
    },
  });
}

export interface FindCandidateAvailabilitiesFilter {
  excludeTeamId: string;
  format?: MatchFormat;
  startAt?: Date;
  endAt?: Date;
}

export function findCandidateAvailabilities(
  filter: FindCandidateAvailabilitiesFilter,
  db: RepositoryContext = prisma,
): Promise<TeamAvailability[]> {
  const where: Prisma.TeamAvailabilityWhereInput = {
    teamId: { not: filter.excludeTeamId },
    status: "OPEN",
  };
  if (filter.format) {
    where.format = filter.format;
  }
  if (filter.startAt && filter.endAt) {
    where.startAt = { lt: filter.endAt };
    where.endAt = { gt: filter.startAt };
  }
  return db.teamAvailability.findMany({
    where,
    orderBy: [{ startAt: "asc" }, { id: "asc" }],
  });
}

// ---- Match Challenge Persistence ----

export interface CreateChallengeRecord {
  challengerTeamId: string;
  opponentTeamId: string;
  challengerAvailabilityId: string;
  opponentAvailabilityId: string;
  organizerUserId: string;
  format: MatchFormat;
  startAt: Date;
  endAt: Date;
  city: City;
  originLat: number;
  originLng: number;
  radiusKm: number;
  responseDeadline: Date;
  bookingDeadline?: Date | null;
  status?: ChallengeStatus;
  message?: string | null;
}

export function createChallenge(
  data: CreateChallengeRecord,
  db: RepositoryContext = prisma,
): Promise<MatchChallenge> {
  return db.matchChallenge.create({
    data: {
      challengerTeamId: data.challengerTeamId,
      opponentTeamId: data.opponentTeamId,
      challengerAvailabilityId: data.challengerAvailabilityId,
      opponentAvailabilityId: data.opponentAvailabilityId,
      organizerUserId: data.organizerUserId,
      format: data.format,
      startAt: data.startAt,
      endAt: data.endAt,
      city: data.city,
      originLat: data.originLat,
      originLng: data.originLng,
      radiusKm: data.radiusKm,
      responseDeadline: data.responseDeadline,
      bookingDeadline: data.bookingDeadline ?? null,
      status: data.status ?? "PENDING",
      message: data.message ?? null,
    },
  });
}

export function findChallengeById(
  id: string,
  db: RepositoryContext = prisma,
): Promise<MatchChallenge | null> {
  return db.matchChallenge.findUnique({ where: { id } });
}

export async function lockChallengeById(
  id: string,
  db: RepositoryContext = prisma,
): Promise<MatchChallenge | null> {
  try {
    const rows = await db.$queryRaw<MatchChallenge[]>`
      SELECT * FROM match_challenges WHERE id = ${id} FOR UPDATE
    `;
    return rows[0] ?? null;
  } catch {
    return db.matchChallenge.findUnique({ where: { id } });
  }
}

export function findChallengeWithTeams(id: string, db: RepositoryContext = prisma) {
  return db.matchChallenge.findUnique({
    where: { id },
    include: {
      challengerTeam: { select: { name: true } },
      opponentTeam: { select: { name: true, status: true } },
    },
  });
}

export function findPendingChallengeByAvailabilities(
  challengerAvailabilityId: string,
  opponentAvailabilityId: string,
  db: RepositoryContext = prisma,
): Promise<MatchChallenge | null> {
  return db.matchChallenge.findFirst({
    where: {
      challengerAvailabilityId,
      opponentAvailabilityId,
      status: "PENDING",
    },
  });
}

export async function acquireAvailabilityLock(
  availabilityId: string,
  db: RepositoryContext = prisma,
): Promise<void> {
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`team_availability_id:${availabilityId}`}))`;
}

export interface UpdateChallengeRecord {
  status?: ChallengeStatus;
  respondedAt?: Date | null;
  cancelledAt?: Date | null;
  bookingDeadline?: Date | null;
}

export function updateChallenge(
  id: string,
  data: UpdateChallengeRecord,
  db: RepositoryContext = prisma,
): Promise<MatchChallenge> {
  return db.matchChallenge.update({
    where: { id },
    data: {
      ...(data.status !== undefined && { status: data.status }),
      ...(data.respondedAt !== undefined && { respondedAt: data.respondedAt }),
      ...(data.cancelledAt !== undefined && { cancelledAt: data.cancelledAt }),
      ...(data.bookingDeadline !== undefined && { bookingDeadline: data.bookingDeadline }),
    },
  });
}

/**
 * Applies a challenge transition only while the row is still in the expected
 * lifecycle state. The predicate makes concurrent terminal transitions race
 * safely: exactly one writer can move a PENDING (or ACCEPTED) row forward.
 */
export async function updateChallengeIfStatus(
  id: string,
  expectedStatus: ChallengeStatus,
  data: UpdateChallengeRecord,
  db: RepositoryContext = prisma,
): Promise<MatchChallenge | null> {
  const result = await db.matchChallenge.updateMany({
    where: { id, status: expectedStatus },
    data: {
      ...(data.status !== undefined && { status: data.status }),
      ...(data.respondedAt !== undefined && { respondedAt: data.respondedAt }),
      ...(data.cancelledAt !== undefined && { cancelledAt: data.cancelledAt }),
      ...(data.bookingDeadline !== undefined && { bookingDeadline: data.bookingDeadline }),
    },
  });

  if (result.count === 0) {
    return null;
  }

  return db.matchChallenge.findUnique({ where: { id } });
}

export function matchAvailabilities(
  ids: string[],
  matchedAt: Date,
  db: RepositoryContext = prisma,
): Promise<{ count: number }> {
  return db.teamAvailability.updateMany({
    where: {
      id: { in: ids },
      status: "OPEN",
    },
    data: {
      status: "MATCHED",
      matchedAt,
    },
  });
}

export function expireOtherPendingChallenges(
  activeChallengeId: string,
  availabilityIds: string[],
  db: RepositoryContext = prisma,
): Promise<{ count: number }> {
  return db.matchChallenge.updateMany({
    where: {
      id: { not: activeChallengeId },
      status: "PENDING",
      OR: [
        { challengerAvailabilityId: { in: availabilityIds } },
        { opponentAvailabilityId: { in: availabilityIds } },
      ],
    },
    data: {
      status: "EXPIRED",
    },
  });
}

export function findDueChallenges(
  now: Date,
  db: RepositoryContext = prisma,
): Promise<
  Array<{
    id: string;
    status: ChallengeStatus;
    challengerTeamId: string;
    opponentTeamId: string;
    organizerUserId: string;
    responseDeadline: Date;
    bookingDeadline: Date | null;
    startAt: Date;
  }>
> {
  return db.matchChallenge.findMany({
    where: {
      OR: [
        {
          status: "PENDING",
          OR: [
            { responseDeadline: { lte: now } },
            { startAt: { lte: now } },
          ],
        },
        {
          status: "ACCEPTED",
          OR: [
            { bookingDeadline: { lte: now } },
            { startAt: { lte: now } },
          ],
        },
      ],
    },
    select: {
      id: true,
      status: true,
      challengerTeamId: true,
      opponentTeamId: true,
      organizerUserId: true,
      responseDeadline: true,
      bookingDeadline: true,
      startAt: true,
    },
  });
}

/**
 * Locks the given ACCEPTED challenges and returns the ids it locked. Rows held
 * by another transaction (a Booking being created) are skipped, so the sweep
 * never waits on them and catches them on its next run.
 */
export async function lockAcceptedChallengeIdsSkipLocked(
  ids: readonly string[],
  db: RepositoryContext,
): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await db.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM match_challenges
    WHERE id = ANY(${[...ids]}::text[]) AND status = 'ACCEPTED'
    FOR UPDATE SKIP LOCKED
  `;
  return rows.map((row) => row.id);
}

/**
 * Expires the given challenges that are still due (PENDING past a deadline or
 * start, ACCEPTED past the booking deadline or start) and returns the ids it
 * changed.
 */
export async function expireChallengesByIds(
  ids: readonly string[],
  now: Date,
  db: RepositoryContext,
): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await db.matchChallenge.updateManyAndReturn({
    where: {
      id: { in: [...ids] },
      OR: [
        {
          status: "PENDING",
          OR: [{ responseDeadline: { lte: now } }, { startAt: { lte: now } }],
        },
        {
          status: "ACCEPTED",
          OR: [{ bookingDeadline: { lte: now } }, { startAt: { lte: now } }],
        },
      ],
    },
    data: { status: "EXPIRED" },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

export interface ListChallengesFilter {
  teamIds: string[];
  status?: ChallengeStatus;
  page?: number;
  pageSize?: number;
}

export async function findInboxChallenges(
  filter: ListChallengesFilter,
  db: RepositoryContext = prisma,
): Promise<{ items: MatchChallenge[]; total: number }> {
  const page = Math.max(1, filter.page ?? 1);
  const pageSize = Math.max(1, filter.pageSize ?? 20);
  const where: Prisma.MatchChallengeWhereInput = {
    opponentTeamId: { in: filter.teamIds },
  };
  if (filter.status) {
    where.status = filter.status;
  }
  const [total, items] = await Promise.all([
    db.matchChallenge.count({ where }),
    db.matchChallenge.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { items, total };
}

export async function findOutboxChallenges(
  filter: ListChallengesFilter,
  db: RepositoryContext = prisma,
): Promise<{ items: MatchChallenge[]; total: number }> {
  const page = Math.max(1, filter.page ?? 1);
  const pageSize = Math.max(1, filter.pageSize ?? 20);
  const where: Prisma.MatchChallengeWhereInput = {
    challengerTeamId: { in: filter.teamIds },
  };
  if (filter.status) {
    where.status = filter.status;
  }
  const [total, items] = await Promise.all([
    db.matchChallenge.count({ where }),
    db.matchChallenge.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { items, total };
}

/**
 * Challenges a Captain may still have to act on: PENDING ones sent to the Teams
 * they captain, and ACCEPTED ones they organize, both before their deadline.
 */
export function findCaptainActionChallenges(
  filter: { answerTeamIds: string[]; organizerUserId: string; now: Date },
  db: RepositoryContext = prisma,
) {
  const { answerTeamIds, organizerUserId, now } = filter;
  return db.matchChallenge.findMany({
    where: {
      startAt: { gt: now },
      OR: [
        { status: "PENDING", opponentTeamId: { in: answerTeamIds }, responseDeadline: { gt: now } },
        {
          status: "ACCEPTED",
          organizerUserId,
          OR: [{ bookingDeadline: null }, { bookingDeadline: { gt: now } }],
        },
      ],
    },
    include: {
      challengerTeam: { select: { id: true, name: true } },
      opponentTeam: { select: { id: true, name: true } },
    },
  });
}

// ---------------------------------------------------------------------------
// Reconciliation Queries (M13-T03)
// ---------------------------------------------------------------------------

export function findActiveAvailabilitiesForReconciliation(
  db: RepositoryContext = prisma,
): Promise<Array<{ id: string; expiresAt: Date; endAt: Date }>> {
  return db.teamAvailability.findMany({
    where: {
      status: "OPEN",
    },
    select: {
      id: true,
      expiresAt: true,
      endAt: true,
    },
    orderBy: { id: "asc" },
  });
}

export function findActiveChallengesForReconciliation(
  db: RepositoryContext = prisma,
): Promise<
  Array<{
    id: string;
    status: ChallengeStatus;
    createdAt: Date;
    respondedAt: Date | null;
    responseDeadline: Date;
    bookingDeadline: Date | null;
  }>
> {
  return db.matchChallenge.findMany({
    where: {
      status: { in: ["PENDING", "ACCEPTED"] },
    },
    select: {
      id: true,
      status: true,
      createdAt: true,
      respondedAt: true,
      responseDeadline: true,
      bookingDeadline: true,
    },
    orderBy: { id: "asc" },
  });
}

// ---------------------------------------------------------------------------
// A deleted account (Spec 20)
// ---------------------------------------------------------------------------

/** Teams for which the Player published a window that has no city of its own. */
export async function findTeamIdsOfWindowsWithoutCity(
  createdById: string,
  db: RepositoryContext,
): Promise<string[]> {
  const windows = await db.teamAvailability.findMany({
    where: { createdById, city: null },
    select: { teamId: true },
    distinct: ["teamId"],
  });
  return windows.map((window) => window.teamId);
}

/** Empties the message and moves the origin of windows the Player published. */
export async function eraseWindows(
  where: { createdById: string; city: City } | { createdById: string; city: null; teamId: string },
  origin: { lat: number; lng: number },
  db: RepositoryContext,
): Promise<void> {
  await db.teamAvailability.updateMany({
    where,
    data: { message: null, originLat: origin.lat, originLng: origin.lng },
  });
}

/** The same for challenges they sent. */
export async function eraseChallenges(
  where: { organizerUserId: string; city: City },
  origin: { lat: number; lng: number },
  db: RepositoryContext,
): Promise<void> {
  await db.matchChallenge.updateMany({
    where,
    data: { message: null, originLat: origin.lat, originLng: origin.lng },
  });
}

export async function reassignWindows(
  teamId: string,
  fromUserId: string,
  toUserId: string,
  db: RepositoryContext,
): Promise<void> {
  await db.teamAvailability.updateMany({
    where: { teamId, createdById: fromUserId },
    data: { createdById: toUserId },
  });
}

export async function reassignUnfinishedChallenges(
  teamId: string,
  fromUserId: string,
  toUserId: string,
  now: Date,
  db: RepositoryContext,
): Promise<void> {
  await db.matchChallenge.updateMany({
    where: {
      challengerTeamId: teamId,
      organizerUserId: fromUserId,
      status: { in: ["PENDING", "ACCEPTED"] },
      endAt: { gt: now },
    },
    data: { organizerUserId: toUserId },
  });
}

export async function cancelOpenWindow(
  id: string,
  now: Date,
  db: RepositoryContext,
): Promise<void> {
  await db.teamAvailability.updateMany({
    where: { id, status: "OPEN" },
    data: { status: "CANCELLED", cancelledAt: now },
  });
}

/** The Team's challenges, sent and received, whose time isn't over. Locked until the transaction ends. */
export function lockUnfinishedChallengesOfTeam(
  teamId: string,
  now: Date,
  db: RepositoryContext,
): Promise<MatchChallenge[]> {
  return db.$queryRaw<MatchChallenge[]>`
    SELECT * FROM "match_challenges"
    WHERE ("challengerTeamId" = ${teamId} OR "opponentTeamId" = ${teamId})
      AND "status" IN ('PENDING', 'ACCEPTED')
      AND "endAt" > ${now}
    ORDER BY "id"
    FOR UPDATE
  `;
}
