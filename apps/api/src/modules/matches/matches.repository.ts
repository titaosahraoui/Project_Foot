import type {
  MatchFormat,
  MatchLineupSource,
  MatchParticipantRole,
  MatchStatus,
  PlayerPosition,
  MatchResultSubmitterRole,
  ResultVerificationMethod,
  MatchConsensusWindowStatus,
  MatchResultDisputeStatus,
  Prisma,
} from "@prisma/client";
import { prisma } from "../../lib/prisma";
import type { RepositoryContext } from "../../lib/transaction";

export const matchWithParticipantsInclude = {
  participants: true,
} satisfies Prisma.MatchInclude;

export type MatchWithParticipants = Prisma.MatchGetPayload<{
  include: typeof matchWithParticipantsInclude;
}>;

export const matchDetailInclude = {
  homeTeam: {
    select: {
      id: true,
      name: true,
      logoUrl: true,
      rating: {
        select: {
          rating: true,
        },
      },
    },
  },
  awayTeam: {
    select: {
      id: true,
      name: true,
      logoUrl: true,
      rating: {
        select: {
          rating: true,
        },
      },
    },
  },
  homeCaptain: {
    select: { id: true, displayName: true },
  },
  awayCaptain: {
    select: { id: true, displayName: true },
  },
  pitchOwner: {
    select: { id: true, displayName: true },
  },
  booking: {
    select: {
      organizerUserId: true,
      tournamentMatchId: true,
      format: true,
      priceAmountMinor: true,
      currency: true,
      paymentStatus: true,
      pitchId: true,
      pitch: {
        select: {
          id: true,
          name: true,
          address: true,
          city: true,
          surface: true,
          lat: true,
          lng: true,
        },
      },
    },
  },
  participants: true,
  consensusWindow: {
    select: { status: true, closesAt: true },
  },
} satisfies Prisma.MatchInclude;

export type MatchWithDetail = Prisma.MatchGetPayload<{
  include: typeof matchDetailInclude;
}>;

export interface CreateScheduledMatchData {
  bookingId: string;
  homeTeamId: string;
  awayTeamId: string;
  homeCaptainId: string;
  awayCaptainId: string;
  pitchOwnerId: string;
  startAt: Date;
  endAt: Date;
  format: MatchFormat;
  status?: MatchStatus;
  participants: Array<{
    teamId: string;
    captainId: string;
    role: MatchParticipantRole;
  }>;
}

/**
 * Creates a scheduled match and its two participants in a single atomic insert.
 * Must be executed in the caller's transaction context.
 */
export async function createScheduledMatch(
  data: CreateScheduledMatchData,
  db: RepositoryContext = prisma,
): Promise<MatchWithParticipants> {
  const { participants, ...matchData } = data;

  return db.match.create({
    data: {
      ...matchData,
      status: matchData.status ?? "SCHEDULED",
      participants: {
        create: participants.map((p) => ({
          teamId: p.teamId,
          captainId: p.captainId,
          role: p.role,
        })),
      },
    },
    include: matchWithParticipantsInclude,
  });
}

/** Several matches with their participants, in one insert each. */
export async function createScheduledMatches(
  data: (Omit<CreateScheduledMatchData, "status" | "participants"> & { createdAt: Date })[],
  db: RepositoryContext,
): Promise<{ id: string; startAt: Date; endAt: Date; createdAt: Date }[]> {
  const matches = await db.match.createManyAndReturn({ data });
  await db.matchParticipant.createMany({
    data: matches.flatMap(({ id: matchId, homeTeamId, awayTeamId, homeCaptainId, awayCaptainId }) => [
      { matchId, teamId: homeTeamId, captainId: homeCaptainId, role: "HOME" as const },
      { matchId, teamId: awayTeamId, captainId: awayCaptainId, role: "AWAY" as const },
    ]),
  });
  return matches;
}

/**
 * Finds a scheduled match by its bookingId, including participants.
 */
export async function findMatchByBookingId(
  bookingId: string,
  db: RepositoryContext = prisma,
): Promise<MatchWithParticipants | null> {
  return db.match.findUnique({
    where: { bookingId },
    include: matchWithParticipantsInclude,
  });
}

/**
 * Finds a scheduled match by its ID, including participants.
 */
export async function findMatchById(
  id: string,
  db: RepositoryContext = prisma,
): Promise<MatchWithParticipants | null> {
  return db.match.findUnique({
    where: { id },
    include: matchWithParticipantsInclude,
  });
}

/**
 * Finds a scheduled match by its ID with all details for public fixtures view.
 */
export async function findMatchDetailById(
  id: string,
  db: RepositoryContext = prisma,
): Promise<MatchWithDetail | null> {
  return db.match.findUnique({
    where: { id },
    include: matchDetailInclude,
  });
}

export function findMatchDetailsByIds(ids: string[], db: RepositoryContext): Promise<MatchWithDetail[]> {
  return db.match.findMany({ where: { id: { in: ids } }, include: matchDetailInclude });
}

/**
 * Returns matches for a viewer with participant, pitch, and booking projection
 * in a single Prisma query.
 */
export async function countMatchesForViewer(
  where: Prisma.MatchWhereInput,
  db: RepositoryContext = prisma,
): Promise<number> {
  return db.match.count({ where });
}

export async function findMatchesForViewer(
  options: {
    where: Prisma.MatchWhereInput;
    orderBy?: Prisma.MatchOrderByWithRelationInput;
    skip?: number;
    take?: number;
  },
  db: RepositoryContext = prisma,
): Promise<MatchWithDetail[]> {
  return db.match.findMany({
    where: options.where,
    orderBy: options.orderBy,
    skip: options.skip,
    take: options.take,
    include: matchDetailInclude,
  });
}

/**
 * Finds matches with detailed view and pagination support.
 */
export async function findMatchesWithDetail(
  options: {
    where: Prisma.MatchWhereInput;
    orderBy: Prisma.MatchOrderByWithRelationInput;
    skip: number;
    take: number;
  },
  db: RepositoryContext = prisma,
): Promise<{ items: MatchWithDetail[]; total: number }> {
  const [items, total] = await Promise.all([
    findMatchesForViewer(options, db),
    db.match.count({
      where: options.where,
    }),
  ]);

  return { items, total };
}

/**
 * Checks whether a team has any confirmed future matches scheduled.
 */
export async function hasFutureConfirmedMatch(
  teamId: string,
  now: Date = new Date(),
  db: RepositoryContext = prisma,
): Promise<boolean> {
  const match = await db.match.findFirst({
    where: {
      status: "SCHEDULED",
      endAt: { gt: now },
      OR: [
        { homeTeamId: teamId },
        { awayTeamId: teamId },
      ],
    },
    select: { id: true },
  });
  return match !== null;
}

export async function hasMatchBetween(
  teamId: string,
  { startAt, endAt, exceptMatchId }: { startAt: Date; endAt: Date; exceptMatchId?: string },
  db: RepositoryContext,
): Promise<boolean> {
  const match = await db.match.findFirst({
    where: {
      id: { not: exceptMatchId },
      status: "SCHEDULED",
      startAt: { lt: endAt },
      endAt: { gt: startAt },
      OR: [{ homeTeamId: teamId }, { awayTeamId: teamId }],
    },
    select: { id: true },
  });
  return match !== null;
}

/**
 * Updates match status by bookingId.
 */
/** Cancels the matches of these Bookings. Returns their ids. */
export async function cancelMatchesByBookingIds(bookingIds: string[], db: RepositoryContext): Promise<string[]> {
  const matches = await db.match.updateManyAndReturn({
    where: { bookingId: { in: bookingIds } },
    data: { status: "CANCELLED" },
    select: { id: true },
  });
  return matches.map((match) => match.id);
}

export async function updateMatchStatusByBookingId(
  bookingId: string,
  status: MatchStatus,
  db: RepositoryContext = prisma,
): Promise<MatchWithParticipants | null> {
  return db.match.update({
    where: { bookingId },
    data: { status },
    include: matchWithParticipantsInclude,
  });
}

// ---------------------------------------------------------------------------
// Match Lineup Snapshots (M09-T02)
// ---------------------------------------------------------------------------

export const matchLineupSnapshotInclude = {
  players: {
    orderBy: { sortOrder: "asc" as const },
  },
} satisfies Prisma.MatchLineupSnapshotInclude;

export type MatchLineupSnapshotWithPlayers = Prisma.MatchLineupSnapshotGetPayload<{
  include: typeof matchLineupSnapshotInclude;
}>;

export interface CreateLineupSnapshotData {
  matchId: string;
  teamId: string;
  formationCode: string;
  source?: MatchLineupSource;
  submittedById: string;
  version?: number;
  isCurrent?: boolean;
  players: Array<{
    userId: string;
    displayName: string;
    avatarUrl?: string | null;
    primaryPosition?: PlayerPosition | null;
    positionCode: string;
    sortOrder: number;
  }>;
}

export async function createLineupSnapshot(
  data: CreateLineupSnapshotData,
  db: RepositoryContext = prisma,
): Promise<MatchLineupSnapshotWithPlayers> {
  return db.matchLineupSnapshot.create({
    data: {
      matchId: data.matchId,
      teamId: data.teamId,
      formationCode: data.formationCode,
      source: data.source,
      submittedById: data.submittedById,
      version: data.version ?? 1,
      isCurrent: data.isCurrent ?? true,
      players: {
        create: data.players.map((p) => ({
          userId: p.userId,
          displayName: p.displayName,
          avatarUrl: p.avatarUrl ?? null,
          primaryPosition: p.primaryPosition ?? null,
          positionCode: p.positionCode,
          sortOrder: p.sortOrder,
        })),
      },
    },
    include: matchLineupSnapshotInclude,
  });
}

export async function findLatestLineupSnapshot(
  matchId: string,
  teamId: string,
  db: RepositoryContext = prisma,
): Promise<MatchLineupSnapshotWithPlayers | null> {
  return db.matchLineupSnapshot.findFirst({
    where: { matchId, teamId, isCurrent: true },
    orderBy: { version: "desc" },
    include: matchLineupSnapshotInclude,
  });
}

export async function findLineupSnapshotsByMatchAndTeam(
  matchId: string,
  teamId: string,
  db: RepositoryContext = prisma,
): Promise<MatchLineupSnapshotWithPlayers[]> {
  return db.matchLineupSnapshot.findMany({
    where: { matchId, teamId },
    orderBy: { version: "desc" },
    include: matchLineupSnapshotInclude,
  });
}

export async function findCurrentLineupsByMatchId(
  matchId: string,
  db: RepositoryContext = prisma,
): Promise<MatchLineupSnapshotWithPlayers[]> {
  return db.matchLineupSnapshot.findMany({
    where: { matchId, isCurrent: true },
    orderBy: { submittedAt: "asc" },
    include: matchLineupSnapshotInclude,
  });
}

export async function findTournamentMatchId(matchId: string, db: RepositoryContext): Promise<string | null> {
  const match = await db.match.findUnique({
    where: { id: matchId },
    select: { booking: { select: { tournamentMatchId: true } } },
  });
  return match?.booking.tournamentMatchId ?? null;
}

/** Until the transaction ends, no other match of the tournament settles its Lineups. */
export async function lockTournamentLineups(tournamentId: string, db: RepositoryContext): Promise<void> {
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`tournament-lineups:${tournamentId}`}, 0))`;
}

/** The current Lineups of these tournament matches, once they have started and unless they weren't played. */
export function findStartedLineups(tournamentMatchIds: string[], now: Date, db: RepositoryContext) {
  return db.matchLineupSnapshot.findMany({
    where: {
      isCurrent: true,
      match: {
        booking: { tournamentMatchId: { in: tournamentMatchIds } },
        status: { notIn: ["CANCELLED", "NO_SHOW"] },
        startAt: { lte: now },
      },
    },
    select: {
      id: true,
      matchId: true,
      teamId: true,
      submittedAt: true,
      match: { select: { status: true, startAt: true, booking: { select: { tournamentMatchId: true } } } },
      players: { select: { userId: true } },
    },
  });
}
export type StartedLineup = Awaited<ReturnType<typeof findStartedLineups>>[number];

export async function removeLineupPlayers(
  snapshotIds: string[],
  userIds: string[],
  db: RepositoryContext,
): Promise<void> {
  if (snapshotIds.length === 0 || userIds.length === 0) return;
  await db.matchLineupPlayer.deleteMany({ where: { snapshotId: { in: snapshotIds }, userId: { in: userIds } } });
}

export async function supersedeLineupSnapshot(
  snapshotId: string,
  data: { replacedById: string; replacementReason?: string },
  db: RepositoryContext = prisma,
): Promise<void> {
  await db.matchLineupSnapshot.update({
    where: { id: snapshotId },
    data: {
      isCurrent: false,
      replacedAt: new Date(),
      replacedById: data.replacedById,
      replacementReason: data.replacementReason ?? null,
    },
  });
}

// ---------------------------------------------------------------------------
// Match Result Consensus & Submissions (Milestone 11)
// ---------------------------------------------------------------------------

export const matchWithConsensusInclude = {
  booking: true,
  participants: true,
  resultSubmissions: {
    orderBy: { submittedAt: "asc" as const },
  },
  result: true,
  resultDisputes: {
    orderBy: { createdAt: "desc" as const },
  },
  consensusWindow: true,
} satisfies Prisma.MatchInclude;

export type MatchWithConsensus = Prisma.MatchGetPayload<{
  include: typeof matchWithConsensusInclude;
}>;

export async function lockMatch(
  id: string,
  db: RepositoryContext = prisma,
): Promise<void> {
  await (db as any).$queryRaw`SELECT id FROM matches WHERE id = ${id} FOR UPDATE`;
}

export async function findMatchWithConsensus(
  id: string,
  db: RepositoryContext = prisma,
): Promise<MatchWithConsensus | null> {
  return db.match.findUnique({
    where: { id },
    include: matchWithConsensusInclude,
  });
}

export function findMatchWithTeamsAndSubmissions(id: string, db: RepositoryContext = prisma) {
  return db.match.findUnique({
    where: { id },
    include: {
      homeTeam: { select: { name: true } },
      awayTeam: { select: { name: true } },
      resultSubmissions: { select: { role: true } },
      booking: { select: { tournamentMatchId: true } },
    },
  });
}

export interface CreateMatchResultSubmissionData {
  matchId: string;
  submitterUserId: string;
  role: MatchResultSubmitterRole;
  homeScore: number;
  awayScore: number;
  homeShootout?: number | null;
  awayShootout?: number | null;
  submittedAt?: Date;
}

export async function createMatchResultSubmission(
  data: CreateMatchResultSubmissionData,
  db: RepositoryContext = prisma,
) {
  return db.matchResultSubmission.create({
    data: {
      matchId: data.matchId,
      submitterUserId: data.submitterUserId,
      role: data.role,
      homeScore: data.homeScore,
      awayScore: data.awayScore,
      homeShootout: data.homeShootout,
      awayShootout: data.awayShootout,
      submittedAt: data.submittedAt ?? new Date(),
    },
  });
}

export async function findMatchResultSubmissions(
  matchId: string,
  db: RepositoryContext = prisma,
) {
  return db.matchResultSubmission.findMany({
    where: { matchId },
    orderBy: { submittedAt: "asc" },
  });
}

export interface CreateMatchResultData {
  matchId: string;
  homeScore: number;
  awayScore: number;
  verificationMethod: ResultVerificationMethod;
  verifiedAt?: Date;
  verifiedById?: string | null;
  ratingAppliedAt?: Date | null;
}

export async function createMatchResult(
  data: CreateMatchResultData,
  db: RepositoryContext = prisma,
) {
  return db.matchResult.create({
    data: {
      matchId: data.matchId,
      homeScore: data.homeScore,
      awayScore: data.awayScore,
      verificationMethod: data.verificationMethod,
      verifiedAt: data.verifiedAt ?? new Date(),
      verifiedById: data.verifiedById ?? null,
      ratingAppliedAt: data.ratingAppliedAt ?? null,
    },
  });
}

export async function markMatchResultRatingApplied(
  matchId: string,
  appliedAt: Date = new Date(),
  db: RepositoryContext = prisma,
) {
  if (!(db as any).matchResult) {
    return null;
  }
  return db.matchResult.update({
    where: { matchId },
    data: { ratingAppliedAt: appliedAt },
  });
}

export async function updateMatchStatus(
  matchId: string,
  status: MatchStatus,
  db: RepositoryContext = prisma,
) {
  return db.match.update({
    where: { id: matchId },
    data: { status },
  });
}

/** Still to be played, so nobody is asked for its score, and an Admin has nothing to decide. */
export async function moveMatch(
  matchId: string,
  time: { startAt: Date; endAt: Date },
  db: RepositoryContext,
): Promise<void> {
  await db.match.update({ where: { id: matchId }, data: { ...time, status: "SCHEDULED", scoreRequestedAt: null } });
  await db.matchResultDispute.deleteMany({ where: { matchId, status: "OPEN" } });
}

/** The Captains are asked for the score of a tournament match now. */
export async function requestScore(matchId: string, now: Date, db: RepositoryContext): Promise<void> {
  await db.match.update({
    where: { id: matchId },
    data: { status: "AWAITING_RESULTS", scoreRequestedAt: now },
  });
}

const scoreRequestSelect = {
  id: true,
  status: true,
  endAt: true,
  createdAt: true,
  scoreRequestedAt: true,
} satisfies Prisma.MatchSelect;

export function findScoreRequests(ids: string[]) {
  return prisma.match.findMany({
    where: { id: { in: ids } },
    select: { ...scoreRequestSelect, _count: { select: { resultSubmissions: true } } },
  });
}

/** The tournament matches, by their own id, that have ended and whose score the Pitch Owner can enter. */
export async function findTournamentMatchesToScore(ownerId: string, now: Date): Promise<string[]> {
  const matches = await prisma.match.findMany({
    where: {
      pitchOwnerId: ownerId,
      status: { in: ["SCHEDULED", "AWAITING_RESULTS"] },
      endAt: { lte: now },
      booking: { tournamentMatchId: { not: null }, status: "CONFIRMED" },
    },
    select: { booking: { select: { tournamentMatchId: true } } },
  });
  return matches.map((match) => match.booking.tournamentMatchId!);
}

/** Tournament matches with no score yet, whose Captains have or haven't been asked for it. */
export function findUnscoredTournamentMatches({ isRequested }: { isRequested: boolean }) {
  return prisma.match.findMany({
    where: {
      status: isRequested ? "AWAITING_RESULTS" : "SCHEDULED",
      booking: { tournamentMatchId: { not: null } },
    },
    select: scoreRequestSelect,
    orderBy: { id: "asc" },
  });
}

export interface CreateMatchResultDisputeData {
  matchId: string;
  openedById?: string | null;
  reason: string;
  status?: MatchResultDisputeStatus;
}

export async function createMatchResultDispute(
  data: CreateMatchResultDisputeData,
  db: RepositoryContext = prisma,
) {
  return db.matchResultDispute.create({
    data: {
      matchId: data.matchId,
      openedById: data.openedById ?? null,
      reason: data.reason,
      status: data.status ?? "OPEN",
    },
  });
}

export async function findOpenMatchResultDispute(
  matchId: string,
  db: RepositoryContext = prisma,
) {
  return db.matchResultDispute.findFirst({
    where: {
      matchId,
      status: "OPEN",
    },
    orderBy: { createdAt: "desc" },
  });
}

export const matchResultDisputeInclude = {
  openedBy: {
    select: {
      id: true,
      displayName: true,
      email: true,
    },
  },
  resolvedBy: {
    select: {
      id: true,
      displayName: true,
      email: true,
    },
  },
  match: {
    include: {
      homeTeam: {
        select: {
          id: true,
          name: true,
          logoUrl: true,
        },
      },
      awayTeam: {
        select: {
          id: true,
          name: true,
          logoUrl: true,
        },
      },
      homeCaptain: {
        select: {
          id: true,
          displayName: true,
          email: true,
        },
      },
      awayCaptain: {
        select: {
          id: true,
          displayName: true,
          email: true,
        },
      },
      pitchOwner: {
        select: {
          id: true,
          displayName: true,
          email: true,
        },
      },
      booking: {
        include: {
          pitch: {
            select: {
              id: true,
              name: true,
              address: true,
              city: true,
            },
          },
        },
      },
      resultSubmissions: {
        orderBy: { submittedAt: "asc" },
      },
      result: true,
      consensusWindow: true,
    },
  },
} satisfies Prisma.MatchResultDisputeInclude;

export type MatchResultDisputeWithRelations =
  Prisma.MatchResultDisputeGetPayload<{
    include: typeof matchResultDisputeInclude;
  }>;

export function findMatchResultDisputes(
  filters?: { status?: MatchResultDisputeStatus },
  db: RepositoryContext = prisma,
): Promise<MatchResultDisputeWithRelations[]> {
  const where: Prisma.MatchResultDisputeWhereInput = {};
  if (filters?.status) {
    where.status = filters.status;
  }
  return db.matchResultDispute.findMany({
    where,
    include: matchResultDisputeInclude,
    orderBy: { createdAt: "desc" },
  });
}

export function findMatchResultDisputeById(
  id: string,
  db: RepositoryContext = prisma,
): Promise<MatchResultDisputeWithRelations | null> {
  return db.matchResultDispute.findUnique({
    where: { id },
    include: matchResultDisputeInclude,
  });
}

export async function updateMatchResultDisputeResolution(
  data: {
    disputeId: string;
    resolverId: string;
    homeScore: number;
    awayScore: number;
    reason: string;
    resolvedAt: Date;
    /** Replaces what the person who opened it wrote, once their account is deleted. */
    openingReason?: string;
  },
  db: RepositoryContext = prisma,
): Promise<MatchResultDisputeWithRelations> {
  return db.matchResultDispute.update({
    where: { id: data.disputeId },
    data: {
      status: "RESOLVED",
      resolvedById: data.resolverId,
      resolvedAt: data.resolvedAt,
      resolvedHomeScore: data.homeScore,
      resolvedAwayScore: data.awayScore,
      resolutionNotes: data.reason,
      reason: data.openingReason,
    },
    include: matchResultDisputeInclude,
  });
}

export interface CreateMatchConsensusWindowData {
  matchId: string;
  proposedHomeScore: number;
  proposedAwayScore: number;
  dissentingRole?: MatchResultSubmitterRole | null;
  opensAt: Date;
  closesAt: Date;
  status?: MatchConsensusWindowStatus;
}

export async function createMatchConsensusWindow(
  data: CreateMatchConsensusWindowData,
  db: RepositoryContext = prisma,
) {
  return db.matchConsensusWindow.create({
    data: {
      matchId: data.matchId,
      proposedHomeScore: data.proposedHomeScore,
      proposedAwayScore: data.proposedAwayScore,
      dissentingRole: data.dissentingRole ?? null,
      opensAt: data.opensAt,
      closesAt: data.closesAt,
      status: data.status ?? "OPEN",
    },
  });
}

export async function findMatchConsensusWindow(
  matchId: string,
  db: RepositoryContext = prisma,
) {
  return db.matchConsensusWindow.findUnique({
    where: { matchId },
  });
}

export async function updateMatchConsensusWindow(
  matchId: string,
  data: {
    status?: MatchConsensusWindowStatus;
    dissentingRole?: MatchResultSubmitterRole | null;
  },
  db: RepositoryContext = prisma,
) {
  return db.matchConsensusWindow.update({
    where: { matchId },
    data,
  });
}

export async function findMatchesDueForSubmissionDeadline(
  now: Date,
  db: RepositoryContext = prisma,
) {
  const submissionDeadlineBoundary = new Date(now.getTime() - 48 * 60 * 60 * 1000);
  return db.match.findMany({
    where: {
      status: { in: ["SCHEDULED", "AWAITING_RESULTS"] },
      endAt: { lte: submissionDeadlineBoundary },
      booking: { tournamentMatchId: null },
    },
    include: matchWithConsensusInclude,
    orderBy: { endAt: "asc" },
  });
}

export async function findDueConsensusWindows(
  now: Date,
  db: RepositoryContext = prisma,
) {
  return db.matchConsensusWindow.findMany({
    where: {
      status: "OPEN",
      closesAt: { lte: now },
    },
    include: {
      match: {
        include: matchWithConsensusInclude,
      },
    },
    orderBy: { closesAt: "asc" },
  });
}

// ---------------------------------------------------------------------------
// Reconciliation Queries (M13-T03)
// ---------------------------------------------------------------------------

export function findActiveMatchesForReconciliation(
  db: RepositoryContext = prisma,
): Promise<
  Array<{ id: string; startAt: Date; endAt: Date; createdAt: Date; booking: { tournamentMatchId: string | null } }>
> {
  return db.match.findMany({
    where: {
      status: { in: ["SCHEDULED", "AWAITING_RESULTS"] },
    },
    select: {
      id: true,
      startAt: true,
      endAt: true,
      createdAt: true,
      booking: { select: { tournamentMatchId: true } },
    },
    orderBy: { id: "asc" },
  });
}

export function findActiveConsensusWindowsForReconciliation(
  db: RepositoryContext = prisma,
): Promise<Array<{ matchId: string; closesAt: Date }>> {
  return db.matchConsensusWindow.findMany({
    where: {
      status: "OPEN",
    },
    select: {
      matchId: true,
      closesAt: true,
    },
    orderBy: { matchId: "asc" },
  });
}

// ---------------------------------------------------------------------------
// Owner Score Submission & Dispute Queries (M13-T06)
// ---------------------------------------------------------------------------

export const ownerScoreMatchInclude = {
  booking: {
    include: {
      pitch: true,
    },
  },
  homeTeam: true,
  awayTeam: true,
  resultSubmissions: true,
  consensusWindow: true,
} satisfies Prisma.MatchInclude;

export type OwnerScoreMatchWithRelations = Prisma.MatchGetPayload<{
  include: typeof ownerScoreMatchInclude;
}>;

export async function findPendingOwnerScoreMatches(
  ownerId: string,
  now: Date = new Date(),
  db: RepositoryContext = prisma,
): Promise<OwnerScoreMatchWithRelations[]> {
  const matches = await db.match.findMany({
    where: {
      pitchOwnerId: ownerId,
      status: { in: ["SCHEDULED", "AWAITING_RESULTS", "CONSENSUS_PENDING"] },
      result: null,
      endAt: { lte: now },
      booking: { tournamentMatchId: null },
    },
    include: ownerScoreMatchInclude,
    orderBy: {
      endAt: "desc",
    },
  });

  return matches.filter((m) => {
    const hasOwnerSubmitted = m.resultSubmissions.some(
      (s) => s.role === "PITCH_OWNER" || s.submitterUserId === ownerId,
    );
    if (hasOwnerSubmitted) return false;

    const deadline =
      m.consensusWindow?.closesAt ??
      new Date(m.endAt.getTime() + 48 * 3600 * 1000);
    return now.getTime() <= deadline.getTime();
  });
}

/**
 * Matches past their scheduled end, still without a verified result, where the
 * viewer is the home or away Captain. The service decides which still need the
 * viewer's score or their answer to the agreed score.
 */
export async function findCaptainResultMatches(
  captainId: string,
  now: Date = new Date(),
  db: RepositoryContext = prisma,
): Promise<OwnerScoreMatchWithRelations[]> {
  return db.match.findMany({
    where: {
      OR: [{ homeCaptainId: captainId }, { awayCaptainId: captainId }],
      status: { in: ["SCHEDULED", "AWAITING_RESULTS", "CONSENSUS_PENDING"] },
      result: null,
      endAt: { lte: now },
      // Of a tournament, only what the Captains are asked for.
      AND: { OR: [{ booking: { tournamentMatchId: null } }, { status: "AWAITING_RESULTS" }] },
    },
    include: ownerScoreMatchInclude,
    orderBy: { endAt: "asc" },
  });
}

export const ownerMatchResultDisputeInclude = {
  match: {
    include: {
      homeTeam: true,
      awayTeam: true,
      booking: {
        include: {
          pitch: true,
        },
      },
    },
  },
} satisfies Prisma.MatchResultDisputeInclude;

export type OwnerMatchResultDisputeWithRelations = Prisma.MatchResultDisputeGetPayload<{
  include: typeof ownerMatchResultDisputeInclude;
}>;

export async function findOpenMatchResultDisputesForOwner(
  ownerId: string,
  db: RepositoryContext = prisma,
): Promise<OwnerMatchResultDisputeWithRelations[]> {
  return db.matchResultDispute.findMany({
    where: {
      status: "OPEN",
      match: {
        pitchOwnerId: ownerId,
      },
    },
    include: ownerMatchResultDisputeInclude,
    orderBy: {
      createdAt: "desc",
    },
  });
}

export function findVerifiedLineups(db: RepositoryContext = prisma) {
  return db.match.findMany({
    where: { status: "VERIFIED" },
    select: {
      id: true,
      homeTeamId: true,
      awayTeamId: true,
      result: { select: { homeScore: true, awayScore: true } },
      lineupSnapshots: {
        where: { isCurrent: true },
        select: { teamId: true, players: { select: { userId: true }, orderBy: { sortOrder: "asc" } } },
      },
    },
  });
}

export function countVerifiedAppearancesByUserIds(
  userIds: string[],
  db: RepositoryContext = prisma,
) {
  return db.matchLineupPlayer.groupBy({
    by: ["userId"],
    where: {
      userId: { in: userIds },
      snapshot: { isCurrent: true, match: { status: "VERIFIED" } },
    },
    _count: { _all: true },
  });
}

// ---- A deleted account (Spec 20) ----

/** Matches of this Team that still need its Captain: to play, to score, or to answer an outcome. */
export async function reassignUnfinishedMatches(
  teamId: string,
  fromUserId: string,
  toUserId: string,
  db: RepositoryContext,
): Promise<void> {
  const unfinished: Prisma.MatchWhereInput = {
    OR: [
      { status: { in: ["SCHEDULED", "AWAITING_RESULTS", "CONSENSUS_PENDING", "DISPUTED"] } },
      { booking: { teamOutcomes: { some: { teamId, state: "PENDING_RESPONSE" } } } },
      // A late cancellation the Pitch Owner may still report.
      { booking: { isLateCancellation: true, outcomeReport: null } },
    ],
  };
  await db.matchParticipant.updateMany({
    where: { teamId, captainId: fromUserId, match: unfinished },
    data: { captainId: toUserId },
  });
  await db.match.updateMany({
    where: { homeTeamId: teamId, homeCaptainId: fromUserId, ...unfinished },
    data: { homeCaptainId: toUserId },
  });
  await db.match.updateMany({
    where: { awayTeamId: teamId, awayCaptainId: fromUserId, ...unfinished },
    data: { awayCaptainId: toUserId },
  });
}

/** Takes the Player out of the Lineups of matches that haven't kicked off. */
export async function removeFromUpcomingLineups(
  userId: string,
  now: Date,
  db: RepositoryContext,
): Promise<void> {
  await db.matchLineupPlayer.deleteMany({
    where: { userId, snapshot: { match: { status: "SCHEDULED", startAt: { gt: now } } } },
  });
}

export async function eraseLineupPlayer(
  userId: string,
  displayName: string,
  db: RepositoryContext,
): Promise<void> {
  await db.matchLineupPlayer.updateMany({
    where: { userId },
    data: { displayName, avatarUrl: null, primaryPosition: null },
  });
}

export async function eraseMatchTexts(
  userId: string,
  erasedText: string,
  db: RepositoryContext,
): Promise<void> {
  await db.matchLineupSnapshot.updateMany({
    where: { replacedById: userId, replacementReason: { not: null } },
    data: { replacementReason: null },
  });
  // An Admin still needs the reason of an open dispute. Resolving it erases it.
  await db.matchResultDispute.updateMany({
    where: { openedById: userId, status: "RESOLVED" },
    data: { reason: erasedText },
  });
}
