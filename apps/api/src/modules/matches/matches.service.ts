import type {
  FormatCode,
  ListMatchesQuery,
  MatchDetail,
  MatchFormat,
  MatchLineupSnapshot,
  MatchLineupsResponse,
  MatchParticipantRole,
  MatchStatus,
  MatchSummary,
  MatchTeamLineupView,
  OfflinePaymentStatus,
  PaginatedMatches,
  ReplaceMatchLineupInput,
  ScheduledMatchSummary,
  SubmitMatchLineupInput,
} from "@footconnect/shared";
import {
  formatMatchAlgiersLabels,
  formatMatchResultViewerState,
  submitMatchResultInputSchema,
  disputeMatchResultInputSchema,
  type MatchResultViewerState,
  type SubmitMatchResultInput,
  type DisputeMatchResultInput,
  type MatchResultSubmitterRole,
  type ResultVerificationMethod,
  type MatchResultDisputeStatus,
  type MatchResultSubmission as MatchResultSubmissionDto,
  type MatchResult as MatchResultDto,
  type MatchResultDispute as MatchResultDisputeDto,
  type ResolveMatchResultDisputeInput,
  type MatchConsensusWindow,
  type MatchConsensusWindowStatus,
} from "@footconnect/shared";
import {
  hashIdempotencyRequest,
  readIdempotentResult,
  storeIdempotentResult,
} from "../../lib/idempotency";
import { logLifecycleTransition, metrics } from "../../lib/observability";
import { tryEnqueueLifecycleJob } from "../../lib/queue";
import * as bookingsService from "../bookings/bookings.service";
import * as ratingsService from "../ratings/ratings.service";
import * as notificationsService from "../notifications/notifications.service";
import { evaluateConsensus } from "./result-consensus";
import { prisma } from "../../lib/prisma";
import { withTransaction, type RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import * as teamsService from "../teams/teams.service";
import * as repo from "./matches.repository";
import type {
  MatchLineupSnapshotWithPlayers,
  MatchWithDetail,
  MatchWithParticipants,
} from "./matches.repository";

export interface ScheduleMatchInput {
  bookingId: string;
  homeTeamId?: string;
  awayTeamId?: string;
  challengerTeamId?: string;
  opponentTeamId?: string;
  homeCaptainId?: string;
  awayCaptainId?: string;
  pitchOwnerId: string;
  startAt: Date | string;
  endAt: Date | string;
  format: MatchFormat;
}

export function toScheduledMatchSummary(
  m: MatchWithParticipants,
): ScheduledMatchSummary {
  return {
    id: m.id,
    bookingId: m.bookingId,
    homeTeamId: m.homeTeamId,
    awayTeamId: m.awayTeamId,
    homeCaptainId: m.homeCaptainId,
    awayCaptainId: m.awayCaptainId,
    pitchOwnerId: m.pitchOwnerId,
    startAt: m.startAt instanceof Date ? m.startAt.toISOString() : new Date(m.startAt).toISOString(),
    endAt: m.endAt instanceof Date ? m.endAt.toISOString() : new Date(m.endAt).toISOString(),
    format: m.format as MatchFormat,
    status: m.status as MatchStatus,
    createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : new Date(m.createdAt).toISOString(),
    updatedAt: m.updatedAt instanceof Date ? m.updatedAt.toISOString() : new Date(m.updatedAt).toISOString(),
    participants: m.participants.map((p) => ({
      id: p.id,
      matchId: p.matchId,
      teamId: p.teamId,
      captainId: p.captainId,
      role: p.role as MatchParticipantRole,
      createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : new Date(p.createdAt).toISOString(),
    })),
  };
}

export function toMatchSummary(m: MatchWithDetail): MatchSummary {
  const { algiersDateLabel, algiersTimeRangeLabel, algiersKickoffLabel } =
    formatMatchAlgiersLabels(m.startAt, m.endAt);

  return {
    id: m.id,
    bookingId: m.bookingId,
    homeTeamId: m.homeTeamId,
    awayTeamId: m.awayTeamId,
    homeCaptainId: m.homeCaptainId,
    awayCaptainId: m.awayCaptainId,
    pitchOwnerId: m.pitchOwnerId,
    startAt: m.startAt instanceof Date ? m.startAt.toISOString() : new Date(m.startAt).toISOString(),
    endAt: m.endAt instanceof Date ? m.endAt.toISOString() : new Date(m.endAt).toISOString(),
    format: m.format as MatchFormat,
    status: m.status as MatchStatus,
    createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : new Date(m.createdAt).toISOString(),
    updatedAt: m.updatedAt instanceof Date ? m.updatedAt.toISOString() : new Date(m.updatedAt).toISOString(),
    homeTeam: {
      id: m.homeTeam.id,
      name: m.homeTeam.name,
      logoUrl: m.homeTeam.logoUrl,
      elo: m.homeTeam.rating?.rating ?? 1000,
    },
    awayTeam: {
      id: m.awayTeam.id,
      name: m.awayTeam.name,
      logoUrl: m.awayTeam.logoUrl,
      elo: m.awayTeam.rating?.rating ?? 1000,
    },
    pitch: {
      id: m.booking.pitch.id,
      name: m.booking.pitch.name,
      address: m.booking.pitch.address,
      city: m.booking.pitch.city,
      surface: m.booking.pitch.surface,
      format: m.booking.format ?? m.format,
    },
    homeCaptain: {
      id: m.homeCaptain.id,
      displayName: m.homeCaptain.displayName,
    },
    awayCaptain: {
      id: m.awayCaptain.id,
      displayName: m.awayCaptain.displayName,
    },
    algiersDateLabel,
    algiersTimeRangeLabel,
    algiersKickoffLabel,
    priceAmountMinor: m.booking.priceAmountMinor,
    currency: m.booking.currency,
    paymentStatus: m.booking.paymentStatus as OfflinePaymentStatus,
  };
}

export function toMatchDetail(
  m: MatchWithDetail,
  actorId: string,
  actorRoles: string[],
  userRoleInMatch: string,
  now: Date = new Date(),
): MatchDetail {
  const summary = toMatchSummary(m);

  const isHomeCaptain = actorId === m.homeCaptainId;
  const isAwayCaptain = actorId === m.awayCaptainId;
  const isPitchOwner = actorId === m.pitchOwnerId;
  const isAdmin = actorRoles.includes("ADMIN");
  const isCaptain = isHomeCaptain || isAwayCaptain || isAdmin;

  const isScheduled = m.status === "SCHEDULED";
  const startAtDate = m.startAt instanceof Date ? m.startAt : new Date(m.startAt);
  const endAtDate = m.endAt instanceof Date ? m.endAt : new Date(m.endAt);
  const beforeStart = now < startAtDate;
  const beforeEnd = now < endAtDate;

  const canSubmitLineup = isScheduled && beforeStart && isCaptain;
  const lineupDeadline = startAtDate.toISOString();

  const canCancel = isScheduled && beforeEnd && (isHomeCaptain || isAwayCaptain || isPitchOwner || isAdmin);
  const canSubmitResult = !beforeStart && (isCaptain || isAdmin);
  const canDispute = !beforeStart && (isCaptain || isAdmin);

  const allowedActions: string[] = [];
  if (canSubmitLineup) allowedActions.push("SUBMIT_LINEUP");
  if (canCancel) allowedActions.push("CANCEL");
  if (canSubmitResult) allowedActions.push("SUBMIT_RESULT");
  if (canDispute) allowedActions.push("DISPUTE");

  return {
    ...summary,
    pitchOwner: {
      id: m.pitchOwner.id,
      displayName: m.pitchOwner.displayName,
    },
    participants: m.participants.map((p) => ({
      id: p.id,
      matchId: p.matchId,
      teamId: p.teamId,
      captainId: p.captainId,
      role: p.role as MatchParticipantRole,
      createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : new Date(p.createdAt).toISOString(),
    })),
    viewerActions: {
      canSubmitLineup,
      lineupDeadline,
      canCancel,
      canSubmitResult,
      canDispute,
      role: userRoleInMatch,
      allowedActions,
    },
  };
}

export function toMatchLineupSnapshot(
  snapshot: MatchLineupSnapshotWithPlayers,
): MatchLineupSnapshot {
  return {
    id: snapshot.id,
    matchId: snapshot.matchId,
    teamId: snapshot.teamId,
    formationCode: snapshot.formationCode,
    submittedById: snapshot.submittedById,
    submittedAt:
      snapshot.submittedAt instanceof Date
        ? snapshot.submittedAt.toISOString()
        : new Date(snapshot.submittedAt).toISOString(),
    version: snapshot.version,
    isCurrent: snapshot.isCurrent,
    replacedAt: snapshot.replacedAt
      ? snapshot.replacedAt instanceof Date
        ? snapshot.replacedAt.toISOString()
        : new Date(snapshot.replacedAt).toISOString()
      : null,
    replacedById: snapshot.replacedById ?? null,
    replacementReason: snapshot.replacementReason ?? null,
    players: (snapshot.players ?? []).map((p) => ({
      id: p.id,
      snapshotId: p.snapshotId,
      userId: p.userId,
      displayName: p.displayName,
      avatarUrl: p.avatarUrl ?? null,
      primaryPosition: (p.primaryPosition as any) ?? null,
      positionCode: p.positionCode,
      sortOrder: p.sortOrder,
    })),
  };
}

/**
 * Schedules a match from a confirmed booking.
 * Idempotent by bookingId and snapshots active captain IDs.
 * Accepts shared transaction context and uses only matches-owned tables in its repository.
 */
export async function scheduleFromConfirmedBooking(
  input: ScheduleMatchInput,
  tx?: RepositoryContext,
): Promise<ScheduledMatchSummary> {
  const existing = await repo.findMatchByBookingId(input.bookingId, tx);
  if (existing) {
    return toScheduledMatchSummary(existing);
  }

  const homeTeamId = input.homeTeamId ?? input.challengerTeamId;
  const awayTeamId = input.awayTeamId ?? input.opponentTeamId;

  if (!homeTeamId || !awayTeamId) {
    throw new HttpError(
      400,
      "Both home and away team IDs are required to schedule a match",
      "VALIDATION_ERROR",
    );
  }

  const homeCaptainId =
    input.homeCaptainId ??
    (await teamsService.getActiveCaptainId(homeTeamId, tx));
  const awayCaptainId =
    input.awayCaptainId ??
    (await teamsService.getActiveCaptainId(awayTeamId, tx));

  const startAt = input.startAt instanceof Date ? input.startAt : new Date(input.startAt);
  const endAt = input.endAt instanceof Date ? input.endAt : new Date(input.endAt);

  try {
    const match = await repo.createScheduledMatch(
      {
        bookingId: input.bookingId,
        homeTeamId,
        awayTeamId,
        homeCaptainId,
        awayCaptainId,
        pitchOwnerId: input.pitchOwnerId,
        startAt,
        endAt,
        format: input.format,
        status: "SCHEDULED",
        participants: [
          {
            teamId: homeTeamId,
            captainId: homeCaptainId,
            role: "HOME",
          },
          {
            teamId: awayTeamId,
            captainId: awayCaptainId,
            role: "AWAY",
          },
        ],
      },
      tx,
    );

    const summary = toScheduledMatchSummary(match);
    const deadline = new Date(new Date(summary.endAt).getTime() + 48 * 3600 * 1000);
    await tryEnqueueLifecycleJob("result-deadline", summary.id, deadline);
    const reminderTime = new Date(Math.max(Date.now(), startAt.getTime() - 2 * 3600 * 1000));
    await tryEnqueueLifecycleJob("match-reminder", summary.id, reminderTime);
    return summary;
  } catch (err: unknown) {
    const concurrent = await repo.findMatchByBookingId(input.bookingId, tx);
    if (concurrent) {
      const summary = toScheduledMatchSummary(concurrent);
      const deadline = new Date(new Date(summary.endAt).getTime() + 48 * 3600 * 1000);
      await tryEnqueueLifecycleJob("result-deadline", summary.id, deadline);
      const reminderTime = new Date(Math.max(Date.now(), startAt.getTime() - 2 * 3600 * 1000));
      await tryEnqueueLifecycleJob("match-reminder", summary.id, reminderTime);
      return summary;
    }
    throw err;
  }
}

/**
 * Loads a scheduled match by its unique bookingId.
 */
export async function getMatchByBookingId(
  bookingId: string,
  tx?: RepositoryContext,
): Promise<ScheduledMatchSummary | null> {
  const match = await repo.findMatchByBookingId(bookingId, tx);
  return match ? toScheduledMatchSummary(match) : null;
}

/**
 * Loads a match by its ID.
 */
export async function getMatchById(
  id: string,
  tx?: RepositoryContext,
): Promise<ScheduledMatchSummary | null> {
  const match = await repo.findMatchById(id, tx);
  return match ? toScheduledMatchSummary(match) : null;
}

/**
 * Checks whether a team has any confirmed future matches scheduled.
 */
export async function hasFutureConfirmedMatch(
  teamId: string,
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<boolean> {
  return repo.hasFutureConfirmedMatch(teamId, now, tx);
}

/**
 * Cancels a match by its bookingId in the provided transaction.
 */
export async function cancelMatchByBookingId(
  bookingId: string,
  tx?: RepositoryContext,
): Promise<ScheduledMatchSummary | null> {
  const updated = await repo.updateMatchStatusByBookingId(bookingId, "CANCELLED", tx);
  return updated ? toScheduledMatchSummary(updated) : null;
}

/**
 * Gets detailed match view with viewer permission validation.
 * Player access requires active membership in either participating team;
 * designated captains retain access even if their membership later changes;
 * pitch owner and ADMIN have scoped access.
 */
export async function getMatchDetail(
  actorId: string,
  actorRoles: string[],
  matchId: string,
  now: Date = new Date(),
): Promise<MatchDetail> {
  const match = await repo.findMatchDetailById(matchId);
  if (!match) {
    throw new HttpError(404, "Match not found", "NOT_FOUND");
  }

  let userRoleInMatch: string | null = null;

  if (actorRoles.includes("ADMIN")) {
    userRoleInMatch = "ADMIN";
  } else if (match.pitchOwnerId === actorId) {
    userRoleInMatch = "PITCH_OWNER";
  } else if (match.homeCaptainId === actorId) {
    userRoleInMatch = "HOME_CAPTAIN";
  } else if (match.awayCaptainId === actorId) {
    userRoleInMatch = "AWAY_CAPTAIN";
  } else {
    // Check if player has ACTIVE membership in home or away team
    const activeMembership = await prisma.teamMembership.findFirst({
      where: {
        userId: actorId,
        teamId: { in: [match.homeTeamId, match.awayTeamId] },
        status: "ACTIVE",
      },
    });

    if (activeMembership) {
      userRoleInMatch =
        activeMembership.teamId === match.homeTeamId
          ? "HOME_PLAYER"
          : "AWAY_PLAYER";
    }
  }

  if (!userRoleInMatch) {
    throw new HttpError(
      403,
      "You do not have permission to view this match fixture",
      "FORBIDDEN",
    );
  }

  return toMatchDetail(match, actorId, actorRoles, userRoleInMatch, now);
}

/**
 * Lists matches for the current user as a player or designated captain.
 * Returns matches where user is an active member or designated captain.
 */
export async function getMyMatches(
  actorId: string,
  query: ListMatchesQuery,
  now: Date = new Date(),
): Promise<PaginatedMatches> {
  // Find all teams where user is an ACTIVE member
  const activeMemberships = await prisma.teamMembership.findMany({
    where: { userId: actorId, status: "ACTIVE" },
    select: { teamId: true },
  });
  const activeTeamIds = activeMemberships.map((m) => m.teamId);

  const viewerCondition = {
    OR: [
      { homeCaptainId: actorId },
      { awayCaptainId: actorId },
      ...(activeTeamIds.length > 0
        ? [
            { homeTeamId: { in: activeTeamIds } },
            { awayTeamId: { in: activeTeamIds } },
          ]
        : []),
    ],
  };

  const where: any = {
    ...viewerCondition,
  };

  let orderBy: any = { startAt: "asc" };
  if (query.state === "upcoming") {
    where.endAt = { gte: now };
    orderBy = { startAt: "asc" };
  } else if (query.state === "past") {
    where.endAt = { lt: now };
    orderBy = { startAt: "desc" };
  }

  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? query.limit ?? 20;
  const skip = (page - 1) * pageSize;
  const take = pageSize;

  const [items, total] = await Promise.all([
    repo.findMatchesForViewer({
      where,
      orderBy,
      skip,
      take,
    }),
    repo.countMatchesForViewer(where),
  ]);

  return {
    items: items.map(toMatchSummary),
    total,
    page,
    pageSize,
  };
}

/**
 * Lists matches for pitch owner or admin.
 */
export async function getOwnerMatches(
  actorId: string,
  actorRoles: string[],
  query: ListMatchesQuery,
  now: Date = new Date(),
): Promise<PaginatedMatches> {
  const isAdmin = actorRoles.includes("ADMIN");
  const isPitchOwner = actorRoles.includes("PITCH_OWNER");

  if (!isAdmin && !isPitchOwner) {
    throw new HttpError(
      403,
      "Only pitch owners and admins can access owner match fixtures",
      "FORBIDDEN",
    );
  }

  const where: any = {};
  if (!isAdmin) {
    where.pitchOwnerId = actorId;
  }
  if (query.pitchId) {
    where.booking = { pitchId: query.pitchId };
  }

  let orderBy: any = { startAt: "asc" };
  if (query.state === "upcoming") {
    where.endAt = { gte: now };
    orderBy = { startAt: "asc" };
  } else if (query.state === "past") {
    where.endAt = { lt: now };
    orderBy = { startAt: "desc" };
  }

  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? query.limit ?? 20;
  const skip = (page - 1) * pageSize;
  const take = pageSize;

  const [items, total] = await Promise.all([
    repo.findMatchesForViewer({
      where,
      orderBy,
      skip,
      take,
    }),
    repo.countMatchesForViewer(where),
  ]);

  return {
    items: items.map(toMatchSummary),
    total,
    page,
    pageSize,
  };
}

// ---------------------------------------------------------------------------
// Match Lineup Snapshots (M09-T02)
// ---------------------------------------------------------------------------

/**
 * Submits a match lineup snapshot for a participant team.
 *
 * Rules:
 * - Only the designated captain for that team may submit before match start.
 * - Format and active membership are validated through teams.service (never teams.repository).
 * - First submission creates an immutable snapshot with version = 1.
 * - Before deadline, replacement is allowed ONLY through an audited replace command that
 *   retains the previous snapshot version and increments version.
 * - After match start, returns 409.
 */
export async function submitMatchLineup(
  actorId: string,
  matchId: string,
  teamId: string,
  input: SubmitMatchLineupInput,
  options?: { isReplacement?: boolean; reason?: string; actorRoles?: string[] },
  now: Date = new Date(),
): Promise<MatchLineupSnapshot> {
  const match = await repo.findMatchById(matchId);
  if (!match) {
    throw new HttpError(404, "Match not found", "NOT_FOUND");
  }

  const isHome = match.homeTeamId === teamId;
  const isAway = match.awayTeamId === teamId;
  if (!isHome && !isAway) {
    throw new HttpError(400, "Team is not a participant in this match", "VALIDATION_ERROR");
  }

  const designatedCaptainId = isHome ? match.homeCaptainId : match.awayCaptainId;
  const isAdmin = options?.actorRoles?.includes("ADMIN") ?? false;
  if (actorId !== designatedCaptainId && !isAdmin) {
    throw new HttpError(
      403,
      "Only the designated captain for that team may submit before match start",
      "FORBIDDEN",
    );
  }

  const startAt = match.startAt instanceof Date ? match.startAt : new Date(match.startAt);
  if (now >= startAt) {
    throw new HttpError(
      409,
      "Lineup submission is closed after match start",
      "CONFLICT",
    );
  }

  const slots = input.slots ?? (input as any).players;
  if (!slots || !Array.isArray(slots) || slots.length === 0) {
    throw new HttpError(400, "Lineup slots are required", "VALIDATION_ERROR");
  }

  const isReplacement = options?.isReplacement ?? input.replace ?? false;
  const existing = await repo.findLatestLineupSnapshot(matchId, teamId);

  if (!isReplacement && existing) {
    throw new HttpError(
      409,
      "Lineup already submitted for this match and team. Replacement requires an audited replace command.",
      "CONFLICT",
    );
  }

  if (isReplacement && !existing) {
    throw new HttpError(
      404,
      "No existing lineup snapshot found to replace",
      "NOT_FOUND",
    );
  }

  // Validate active membership and format rules through teams.service
  const memberMap = await teamsService.validateMatchLineup(
    teamId,
    match.format as FormatCode,
    {
      formationCode: input.formationCode,
      slots,
    },
  );

  return withTransaction(async (tx) => {
    let nextVersion = 1;
    if (isReplacement && existing) {
      await repo.supersedeLineupSnapshot(
        existing.id,
        {
          replacedById: actorId,
          replacementReason: options?.reason ?? input.reason ?? "Captain lineup replacement",
        },
        tx,
      );
      nextVersion = existing.version + 1;
    }

    const snapshot = await repo.createLineupSnapshot(
      {
        matchId,
        teamId,
        formationCode: input.formationCode,
        submittedById: actorId,
        version: nextVersion,
        isCurrent: true,
        players: slots.map((s) => {
          const member = memberMap.get(s.userId);
          return {
            userId: s.userId,
            displayName: member?.displayName ?? "Player",
            avatarUrl: member?.avatarUrl ?? null,
            primaryPosition: (member?.primaryPosition as any) ?? null,
            positionCode: s.positionCode,
            sortOrder: s.sortOrder,
          };
        }),
      },
      tx,
    );

    return toMatchLineupSnapshot(snapshot);
  });
}

/**
 * Replaces an existing lineup snapshot with an audited new version.
 */
export async function replaceMatchLineup(
  actorId: string,
  matchId: string,
  teamId: string,
  input: ReplaceMatchLineupInput,
  options?: { reason?: string },
  now: Date = new Date(),
): Promise<MatchLineupSnapshot> {
  return submitMatchLineup(
    actorId,
    matchId,
    teamId,
    input,
    { isReplacement: true, reason: options?.reason ?? input.reason },
    now,
  );
}

/**
 * Retrieves the current lineup snapshot for a match and team.
 */
export async function getMatchLineup(
  matchId: string,
  teamId: string,
): Promise<MatchLineupSnapshot | null> {
  const snapshot = await repo.findLatestLineupSnapshot(matchId, teamId);
  return snapshot ? toMatchLineupSnapshot(snapshot) : null;
}

/**
 * Retrieves the lineup snapshot version history for a match and team.
 */
export async function getMatchLineupHistory(
  matchId: string,
  teamId: string,
): Promise<MatchLineupSnapshot[]> {
  const snapshots = await repo.findLineupSnapshotsByMatchAndTeam(matchId, teamId);
  return snapshots.map(toMatchLineupSnapshot);
}

/**
 * Retrieves all current lineups for a match (home and away).
 */
export async function getMatchLineups(
  matchId: string,
): Promise<MatchLineupSnapshot[]> {
  const snapshots = await repo.findCurrentLineupsByMatchId(matchId);
  return snapshots.map(toMatchLineupSnapshot);
}

/**
 * Retrieves match lineups for home and away teams.
 * Authorization:
 * - Match viewer check: actor must be ADMIN, pitch owner, home captain, away captain,
 *   or active member of home or away team. Otherwise 403.
 * Visibility:
 * - Current public lineup is visible to all authorized viewers.
 * - Latest snapshot and version history are visible ONLY to the owning team captain or an admin.
 *   For other viewers, history is hidden (omitted/undefined).
 */
export async function getMatchLineupsView(
  actorId: string,
  actorRoles: string[],
  matchId: string,
): Promise<MatchLineupsResponse> {
  const match = await repo.findMatchDetailById(matchId);
  if (!match) {
    throw new HttpError(404, "Match not found", "NOT_FOUND");
  }

  const isAdmin = actorRoles.includes("ADMIN");
  const isPitchOwner = match.pitchOwnerId === actorId;
  const isHomeCaptain = match.homeCaptainId === actorId;
  const isAwayCaptain = match.awayCaptainId === actorId;

  let isHomePlayer = false;
  let isAwayPlayer = false;

  if (!isAdmin && !isPitchOwner && !isHomeCaptain && !isAwayCaptain) {
    const activeMemberships = await prisma.teamMembership.findMany({
      where: {
        userId: actorId,
        teamId: { in: [match.homeTeamId, match.awayTeamId] },
        status: "ACTIVE",
      },
    });

    isHomePlayer = activeMemberships.some((m) => m.teamId === match.homeTeamId);
    isAwayPlayer = activeMemberships.some((m) => m.teamId === match.awayTeamId);

    if (!isHomePlayer && !isAwayPlayer) {
      throw new HttpError(
        403,
        "You do not have permission to view this match fixture",
        "FORBIDDEN",
      );
    }
  }

  // Fetch current snapshots
  const homeCurrent = await repo.findLatestLineupSnapshot(matchId, match.homeTeamId);
  const awayCurrent = await repo.findLatestLineupSnapshot(matchId, match.awayTeamId);

  const homeCurrentDto = homeCurrent ? toMatchLineupSnapshot(homeCurrent) : null;
  const awayCurrentDto = awayCurrent ? toMatchLineupSnapshot(awayCurrent) : null;

  // Check history visibility: owning team captain or admin can see version history
  const canSeeHomeHistory = isHomeCaptain || isAdmin;
  const canSeeAwayHistory = isAwayCaptain || isAdmin;

  let homeHistory: MatchLineupSnapshot[] | undefined = undefined;
  if (canSeeHomeHistory) {
    const homeSnaps = await repo.findLineupSnapshotsByMatchAndTeam(matchId, match.homeTeamId);
    homeHistory = homeSnaps.map(toMatchLineupSnapshot);
  }

  let awayHistory: MatchLineupSnapshot[] | undefined = undefined;
  if (canSeeAwayHistory) {
    const awaySnaps = await repo.findLineupSnapshotsByMatchAndTeam(matchId, match.awayTeamId);
    awayHistory = awaySnaps.map(toMatchLineupSnapshot);
  }

  const homeTeamView: MatchTeamLineupView = {
    teamId: match.homeTeamId,
    current: homeCurrentDto,
    lineup: homeCurrentDto,
    ...(homeHistory !== undefined ? { history: homeHistory } : {}),
  };

  const awayTeamView: MatchTeamLineupView = {
    teamId: match.awayTeamId,
    current: awayCurrentDto,
    lineup: awayCurrentDto,
    ...(awayHistory !== undefined ? { history: awayHistory } : {}),
  };

  return {
    matchId,
    homeTeamId: match.homeTeamId,
    awayTeamId: match.awayTeamId,
    homeTeam: homeTeamView,
    awayTeam: awayTeamView,
    lineups: [homeTeamView, awayTeamView],
  };
}

// ---------------------------------------------------------------------------
// Match Result Consensus (Milestone 11)
// ---------------------------------------------------------------------------

export function toMatchResultSubmissionDto(
  s: repo.MatchWithConsensus["resultSubmissions"][number],
): MatchResultSubmissionDto {
  return {
    id: s.id,
    matchId: s.matchId,
    submitterUserId: s.submitterUserId,
    role: s.role as MatchResultSubmitterRole,
    homeScore: s.homeScore,
    awayScore: s.awayScore,
    submittedAt:
      s.submittedAt instanceof Date
        ? s.submittedAt.toISOString()
        : String(s.submittedAt),
  };
}

export function toMatchResultDto(
  r: NonNullable<repo.MatchWithConsensus["result"]>,
): MatchResultDto {
  return {
    id: r.id,
    matchId: r.matchId,
    homeScore: r.homeScore,
    awayScore: r.awayScore,
    verificationMethod: r.verificationMethod as ResultVerificationMethod,
    verifiedAt:
      r.verifiedAt instanceof Date
        ? r.verifiedAt.toISOString()
        : String(r.verifiedAt),
    verifiedById: r.verifiedById ?? null,
    ratingAppliedAt:
      (r as any).ratingAppliedAt instanceof Date
        ? (r as any).ratingAppliedAt.toISOString()
        : (r as any).ratingAppliedAt
          ? String((r as any).ratingAppliedAt)
          : null,
  };
}

export type MatchConsensusWindowDto = MatchConsensusWindow;

export function toMatchConsensusWindowDto(
  w: NonNullable<repo.MatchWithConsensus["consensusWindow"]>,
): MatchConsensusWindowDto {
  return {
    id: w.id,
    matchId: w.matchId,
    proposedHomeScore: w.proposedHomeScore,
    proposedAwayScore: w.proposedAwayScore,
    dissentingRole: (w.dissentingRole as MatchResultSubmitterRole) ?? null,
    opensAt:
      w.opensAt instanceof Date
        ? w.opensAt.toISOString()
        : String(w.opensAt),
    closesAt:
      w.closesAt instanceof Date
        ? w.closesAt.toISOString()
        : String(w.closesAt),
    status: w.status as MatchConsensusWindowStatus,
    createdAt:
      w.createdAt instanceof Date
        ? w.createdAt.toISOString()
        : String(w.createdAt),
    updatedAt:
      w.updatedAt instanceof Date
        ? w.updatedAt.toISOString()
        : String(w.updatedAt),
  };
}

export function toMatchResultDisputeDto(
  d: repo.MatchWithConsensus["resultDisputes"][number],
): MatchResultDisputeDto {
  return {
    id: d.id,
    matchId: d.matchId,
    openedById: d.openedById ?? null,
    reason: d.reason,
    status: d.status as MatchResultDisputeStatus,
    resolutionNotes: d.resolutionNotes ?? null,
    resolvedAt: d.resolvedAt
      ? d.resolvedAt instanceof Date
        ? d.resolvedAt.toISOString()
        : String(d.resolvedAt)
      : null,
    resolvedById: d.resolvedById ?? null,
    resolvedHomeScore: d.resolvedHomeScore ?? null,
    resolvedAwayScore: d.resolvedAwayScore ?? null,
    createdAt:
      d.createdAt instanceof Date
        ? d.createdAt.toISOString()
        : String(d.createdAt),
    updatedAt:
      d.updatedAt instanceof Date
        ? d.updatedAt.toISOString()
        : String(d.updatedAt),
  };
}

async function ensureSystemDispute(
  matchId: string,
  reason: string,
  tx: RepositoryContext,
): Promise<repo.MatchWithConsensus["resultDisputes"][number]> {
  const existingDispute = await repo.findOpenMatchResultDispute(matchId, tx);
  if (existingDispute) {
    return existingDispute;
  }
  return repo.createMatchResultDispute(
    {
      matchId,
      openedById: null,
      reason,
      status: "OPEN",
    },
    tx,
  );
}

/**
 * Submits an independent, hidden match score (Milestone 11 - Task 03).
 *
 * Rules:
 * - Authorizes exactly the snapshotted home captain, away captain, or pitch owner.
 * - Match must have ended and be in SCHEDULED or AWAITING_RESULTS status.
 * - Inserts the role's immutable submission and evaluates consensus in the same transaction.
 * - Identical retry returns the submission state; changed score conflicts (409).
 * - Viewer response reveals only which roles have submitted, never scores (until closed).
 * - After actor's submission, shows their score only.
 * - On unanimous verification candidate, calls the booking-outcome compatibility gate before creating MatchResult.
 * - Does NOT update Elo in this milestone.
 */
export async function submitResult(
  actorId: string,
  matchId: string,
  input: SubmitMatchResultInput,
  idempotencyKey?: string,
  now: Date = new Date(),
): Promise<MatchResultViewerState> {
  const parsedInput = submitMatchResultInputSchema.parse(input);

  const scope = `match_submit_result_${matchId}`;
  const requestHash = hashIdempotencyRequest({ matchId, input: parsedInput });

  if (idempotencyKey) {
    const cached = await readIdempotentResult(actorId, scope, idempotencyKey);
    if (cached) {
      if (cached.requestHash === requestHash) {
        return cached.responseBody as MatchResultViewerState;
      }
      throw new HttpError(
        409,
        "Idempotency key was already used for a different request",
        "CONFLICT",
      );
    }
  }

  // Pre-flight check
  const existing = await repo.findMatchWithConsensus(matchId);
  if (!existing) {
    throw new HttpError(404, "Match not found", "NOT_FOUND");
  }

  let role: MatchResultSubmitterRole | null = null;
  if (actorId === existing.homeCaptainId) {
    role = "HOME_CAPTAIN";
  } else if (actorId === existing.awayCaptainId) {
    role = "AWAY_CAPTAIN";
  } else if (actorId === existing.pitchOwnerId) {
    role = "PITCH_OWNER";
  }

  if (!role) {
    throw new HttpError(
      403,
      "Only the snapshotted home captain, away captain, or pitch owner can submit match results",
      "FORBIDDEN",
    );
  }

  if (now.getTime() < existing.endAt.getTime()) {
    throw new HttpError(
      409,
      "Cannot submit match result before match scheduled end time",
      "STATE_CONFLICT",
    );
  }

  const isConsensusPending = existing.status === "CONSENSUS_PENDING";
  if (
    existing.status !== "SCHEDULED" &&
    existing.status !== "AWAITING_RESULTS" &&
    !isConsensusPending
  ) {
    throw new HttpError(
      409,
      `Cannot submit result for match with status ${existing.status}`,
      "STATE_CONFLICT",
    );
  }

  if (isConsensusPending) {
    if (!existing.consensusWindow || existing.consensusWindow.status !== "OPEN") {
      throw new HttpError(409, "Consensus window is not open", "STATE_CONFLICT");
    }
    if (now.getTime() >= existing.consensusWindow.closesAt.getTime()) {
      throw new HttpError(409, "Consensus window has closed", "STATE_CONFLICT");
    }
  }

  const existingRoleSub = existing.resultSubmissions.find((s) => s.role === role);
  if (existingRoleSub) {
    if (
      existingRoleSub.homeScore === parsedInput.homeScore &&
      existingRoleSub.awayScore === parsedInput.awayScore
    ) {
      return formatMatchResultViewerState({
        matchId: existing.id,
        status: existing.status,
        viewerRole: role,
        submissions: existing.resultSubmissions.map(toMatchResultSubmissionDto),
        result: existing.result ? toMatchResultDto(existing.result) : null,
        dispute: existing.resultDisputes[0]
          ? toMatchResultDisputeDto(existing.resultDisputes[0])
          : null,
        consensusWindow: existing.consensusWindow
          ? toMatchConsensusWindowDto(existing.consensusWindow)
          : null,
      });
    }
    throw new HttpError(
      409,
      "A result submission with different scores already exists for this role",
      "STATE_CONFLICT",
    );
  }

  const assignedRole = role;

  const resultState = await withTransaction(async (tx) => {
    await repo.lockMatch(matchId, tx);
    const match = await repo.findMatchWithConsensus(matchId, tx);
    if (!match) {
      throw new HttpError(404, "Match not found", "NOT_FOUND");
    }

    if (now.getTime() < match.endAt.getTime()) {
      throw new HttpError(
        409,
        "Cannot submit match result before match scheduled end time",
        "STATE_CONFLICT",
      );
    }

    const txIsConsensusPending = match.status === "CONSENSUS_PENDING";
    if (
      match.status !== "SCHEDULED" &&
      match.status !== "AWAITING_RESULTS" &&
      !txIsConsensusPending
    ) {
      throw new HttpError(
        409,
        `Cannot submit result for match with status ${match.status}`,
        "STATE_CONFLICT",
      );
    }

    if (txIsConsensusPending) {
      if (!match.consensusWindow || match.consensusWindow.status !== "OPEN") {
        throw new HttpError(409, "Consensus window is not open", "STATE_CONFLICT");
      }
      if (now.getTime() >= match.consensusWindow.closesAt.getTime()) {
        throw new HttpError(409, "Consensus window has closed", "STATE_CONFLICT");
      }
    }

    const txRoleSub = match.resultSubmissions.find((s) => s.role === assignedRole);
    if (txRoleSub) {
      if (
        txRoleSub.homeScore === parsedInput.homeScore &&
        txRoleSub.awayScore === parsedInput.awayScore
      ) {
        return formatMatchResultViewerState({
          matchId: match.id,
          status: match.status,
          viewerRole: assignedRole,
          submissions: match.resultSubmissions.map(toMatchResultSubmissionDto),
          result: match.result ? toMatchResultDto(match.result) : null,
          dispute: match.resultDisputes[0]
            ? toMatchResultDisputeDto(match.resultDisputes[0])
            : null,
          consensusWindow: match.consensusWindow
            ? toMatchConsensusWindowDto(match.consensusWindow)
            : null,
        });
      }
      throw new HttpError(
        409,
        "A result submission with different scores already exists for this role",
        "STATE_CONFLICT",
      );
    }

    const createdSub = await repo.createMatchResultSubmission(
      {
        matchId,
        submitterUserId: actorId,
        role: assignedRole,
        homeScore: parsedInput.homeScore,
        awayScore: parsedInput.awayScore,
        submittedAt: now,
      },
      tx,
    );

    await notificationsService.recordOutboxEvent(
      `score:submitted:${match.id}:${assignedRole}`,
      "score.submitted",
      {
        matchId: match.id,
        submitterRole: assignedRole === "HOME_CAPTAIN" ? "HOME" : assignedRole === "AWAY_CAPTAIN" ? "AWAY" : "OWNER",
        homeCaptainId: match.homeCaptainId,
        awayCaptainId: match.awayCaptainId,
        pitchOwnerId: match.pitchOwnerId,
        homeScore: parsedInput.homeScore,
        awayScore: parsedInput.awayScore,
      },
      tx,
    );

    const allSubmissions = [...match.resultSubmissions, createdSub];
    const consensus = evaluateConsensus(
      allSubmissions.map((s) => ({
        role: s.role as MatchResultSubmitterRole,
        homeScore: s.homeScore,
        awayScore: s.awayScore,
      })),
      false,
    );

    let nextStatus: MatchStatus = match.status;
    let createdResultRecord: repo.MatchWithConsensus["result"] = null;
    let updatedWindowRecord: repo.MatchWithConsensus["consensusWindow"] = match.consensusWindow ?? null;
    let createdDisputeRecord: repo.MatchWithConsensus["resultDisputes"][number] | null =
      match.resultDisputes[0] ?? null;

    if (consensus.type === "VERIFY_UNANIMOUS") {
      // Gate check
      const gate = await bookingsService.assertBookingOutcomesPermitVerification(
        match.bookingId,
        tx,
      );

      if (gate.permitted) {
        if (!match.result) {
          createdResultRecord = await repo.createMatchResult(
            {
              matchId,
              homeScore: consensus.score.homeScore,
              awayScore: consensus.score.awayScore,
              verificationMethod: "UNANIMOUS",
              verifiedAt: now,
              verifiedById: null,
            },
            tx,
          );
        }
        await repo.updateMatchStatus(matchId, "VERIFIED", tx);
        nextStatus = "VERIFIED";
        if (match.consensusWindow && match.consensusWindow.status === "OPEN") {
          updatedWindowRecord = await repo.updateMatchConsensusWindow(
            matchId,
            { status: "VERIFIED" },
            tx,
          );
        }
        await ratingsService.applyVerifiedResult(
          {
            matchId,
            homeTeamId: match.homeTeamId,
            awayTeamId: match.awayTeamId,
            homeScore: consensus.score.homeScore,
            awayScore: consensus.score.awayScore,
            verificationMethod: "UNANIMOUS",
          },
          tx,
        );
        await repo.markMatchResultRatingApplied(matchId, now, tx);
        metrics.incrementCounter("result_verification_method", { method: "UNANIMOUS" });
        logLifecycleTransition({
          matchId,
          transition: "match.verified",
          previousState: match.status,
          nextState: "VERIFIED",
          metadata: { verificationMethod: "UNANIMOUS" },
        });
      } else if (gate.status === "OUTCOME_CONFLICT") {
        const dispute = await ensureSystemDispute(
          matchId,
          gate.reason ?? "Booking outcome conflict",
          tx,
        );
        createdDisputeRecord = dispute;
        await repo.updateMatchStatus(matchId, "DISPUTED", tx);
        nextStatus = "DISPUTED";
        if (match.consensusWindow && match.consensusWindow.status === "OPEN") {
          updatedWindowRecord = await repo.updateMatchConsensusWindow(
            matchId,
            { status: "DISPUTED" },
            tx,
          );
        }
      } else {
        if (match.status === "SCHEDULED") {
          await repo.updateMatchStatus(matchId, "AWAITING_RESULTS", tx);
          nextStatus = "AWAITING_RESULTS";
        }
      }
    } else if (consensus.type === "START_MAJORITY_PENDING") {
      if (!match.consensusWindow) {
        updatedWindowRecord = await repo.createMatchConsensusWindow(
          {
            matchId,
            proposedHomeScore: consensus.score.homeScore,
            proposedAwayScore: consensus.score.awayScore,
            dissentingRole: consensus.dissentingRole ?? null,
            opensAt: now,
            closesAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
            status: "OPEN",
          },
          tx,
        );
      } else {
        if (
          consensus.dissentingRole &&
          match.consensusWindow.dissentingRole !== consensus.dissentingRole
        ) {
          updatedWindowRecord = await repo.updateMatchConsensusWindow(
            matchId,
            { dissentingRole: consensus.dissentingRole },
            tx,
          );
        }
      }
      await repo.updateMatchStatus(matchId, "CONSENSUS_PENDING", tx);
      nextStatus = "CONSENSUS_PENDING";
      await notificationsService.recordOutboxEvent(
        `majority:pending:${match.id}`,
        "majority.pending",
        {
          matchId: match.id,
          dissentingRole: consensus.dissentingRole,
          homeCaptainId: match.homeCaptainId,
          awayCaptainId: match.awayCaptainId,
        },
        tx,
      );
    } else if (consensus.type === "DISPUTED") {
      const reason = consensus.reason ?? "ALL_DIFFERENT";
      const dispute = await ensureSystemDispute(matchId, reason, tx);
      createdDisputeRecord = dispute;
      await repo.updateMatchStatus(matchId, "DISPUTED", tx);
      nextStatus = "DISPUTED";
      if (match.consensusWindow && match.consensusWindow.status === "OPEN") {
        updatedWindowRecord = await repo.updateMatchConsensusWindow(
          matchId,
          { status: "DISPUTED" },
          tx,
        );
      }
      await notificationsService.recordOutboxEvent(
        `result:disputed:${match.id}`,
        "result.disputed",
        {
          matchId: match.id,
          reason,
          homeCaptainId: match.homeCaptainId,
          awayCaptainId: match.awayCaptainId,
          pitchOwnerId: match.pitchOwnerId,
        },
        tx,
      );
    } else if (consensus.type === "AWAITING_SUBMISSIONS") {
      if (match.status === "SCHEDULED") {
        await repo.updateMatchStatus(matchId, "AWAITING_RESULTS", tx);
        nextStatus = "AWAITING_RESULTS";
      }
    }

    return formatMatchResultViewerState({
      matchId,
      status: nextStatus,
      viewerRole: assignedRole,
      submissions: allSubmissions.map(toMatchResultSubmissionDto),
      result: createdResultRecord
        ? toMatchResultDto(createdResultRecord)
        : match.result
          ? toMatchResultDto(match.result)
          : null,
      dispute: createdDisputeRecord
        ? toMatchResultDisputeDto(createdDisputeRecord)
        : null,
      consensusWindow: updatedWindowRecord
        ? toMatchConsensusWindowDto(updatedWindowRecord)
        : null,
    });
  });

  if (idempotencyKey) {
    await storeIdempotentResult({
      actorId,
      scope,
      key: idempotencyKey,
      requestHash,
      resourceType: "MatchResultSubmission",
      resourceId: `${matchId}_${assignedRole}`,
      responseStatus: 200,
      responseBody: resultState,
      expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
    });
  }

  if (resultState.consensusWindow && resultState.consensusWindow.status === "OPEN") {
    await tryEnqueueLifecycleJob(
      "consensus-finalization",
      matchId,
      resultState.consensusWindow.closesAt,
    );
  }

  await tryEnqueueLifecycleJob(
    "notification-delivery",
    `score:submitted:${matchId}:${assignedRole}`,
    new Date().toISOString(),
  );

  return resultState;
}

export async function getMatchResultViewerState(
  actorId: string | null,
  matchId: string,
  tx?: RepositoryContext,
  actorRoles: string[] = [],
): Promise<MatchResultViewerState> {
  const match = await repo.findMatchWithConsensus(matchId, tx);
  if (!match) {
    throw new HttpError(404, "Match not found", "NOT_FOUND");
  }

  let viewerRole: MatchResultSubmitterRole | null = null;
  if (actorId) {
    if (actorId === match.homeCaptainId) {
      viewerRole = "HOME_CAPTAIN";
    } else if (actorId === match.awayCaptainId) {
      viewerRole = "AWAY_CAPTAIN";
    } else if (actorId === match.pitchOwnerId) {
      viewerRole = "PITCH_OWNER";
    }
  }

  if (!viewerRole && !actorRoles.includes("ADMIN")) {
    const isMember = actorId && (
      await teamsService.isActiveTeamMember(match.homeTeamId, actorId, tx) ||
      await teamsService.isActiveTeamMember(match.awayTeamId, actorId, tx)
    );
    if (!isMember) throw new HttpError(403, "Forbidden", "FORBIDDEN");
  }

  return formatMatchResultViewerState({
    matchId,
    status: match.status,
    viewerRole,
    submissions: match.resultSubmissions.map(toMatchResultSubmissionDto),
    result: match.result ? toMatchResultDto(match.result) : null,
    dispute: match.resultDisputes[0]
      ? toMatchResultDisputeDto(match.resultDisputes[0])
      : null,
    consensusWindow: match.consensusWindow
      ? toMatchConsensusWindowDto(match.consensusWindow)
      : null,
  });
}

/**
 * Processes match score submission deadlines (48 hours after match endAt).
 *
 * Rules:
 * - Matching captains with missing owner verifies CAPTAINS_AGREED without a majority window.
 * - Two matching with one missing captain creates one 24-hour window and moves match to CONSENSUS_PENDING.
 * - Fewer than two matching moves match to DISPUTED.
 * - Retry-safe / idempotent.
 */
export async function processResultDeadlines(
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<{
  processedCount: number;
  verifiedCaptainsAgreedCount: number;
  consensusPendingCount: number;
  disputedCount: number;
}> {
  const processMatch = async (
    matchId: string,
    currentTx: RepositoryContext,
  ): Promise<{
    processed: boolean;
    outcomeType?: "CAPTAINS_AGREED" | "CONSENSUS_PENDING" | "DISPUTED" | "VERIFIED_UNANIMOUS";
  }> => {
    const match = await repo.findMatchWithConsensus(matchId, currentTx);
    if (!match) return { processed: false };

    if (match.status !== "SCHEDULED" && match.status !== "AWAITING_RESULTS") {
      return { processed: false };
    }

    const submissionDeadline = new Date(match.endAt.getTime() + 48 * 60 * 60 * 1000);
    if (now.getTime() < submissionDeadline.getTime()) {
      return { processed: false };
    }

    const consensus = evaluateConsensus(
      match.resultSubmissions.map((s) => ({
        role: s.role as MatchResultSubmitterRole,
        homeScore: s.homeScore,
        awayScore: s.awayScore,
      })),
      true, // deadlinePassed = true
    );

    if (consensus.type === "VERIFY_CAPTAINS_AGREED") {
      const gate = await bookingsService.assertBookingOutcomesPermitVerification(
        match.bookingId,
        currentTx,
      );
      if (gate.permitted) {
        if (!match.result) {
          await repo.createMatchResult(
            {
              matchId: match.id,
              homeScore: consensus.score.homeScore,
              awayScore: consensus.score.awayScore,
              verificationMethod: "CAPTAINS_AGREED",
              verifiedAt: now,
              verifiedById: null,
            },
            currentTx,
          );
        }
        await repo.updateMatchStatus(match.id, "VERIFIED", currentTx);
        await ratingsService.applyVerifiedResult(
          {
            matchId: match.id,
            homeTeamId: match.homeTeamId,
            awayTeamId: match.awayTeamId,
            homeScore: consensus.score.homeScore,
            awayScore: consensus.score.awayScore,
            verificationMethod: "CAPTAINS_AGREED",
          },
          currentTx,
        );
        await repo.markMatchResultRatingApplied(match.id, now, currentTx);
        metrics.incrementCounter("result_verification_method", { method: "CAPTAINS_AGREED" });
        logLifecycleTransition({
          matchId: match.id,
          transition: "match.verified",
          previousState: match.status,
          nextState: "VERIFIED",
          metadata: { verificationMethod: "CAPTAINS_AGREED" },
        });
        return { processed: true, outcomeType: "CAPTAINS_AGREED" };
      } else if (gate.status === "OUTCOME_CONFLICT") {
        await ensureSystemDispute(
          match.id,
          gate.reason ?? "Booking outcome conflict",
          currentTx,
        );
        await repo.updateMatchStatus(match.id, "DISPUTED", currentTx);
        if (match.consensusWindow && match.consensusWindow.status === "OPEN") {
          await repo.updateMatchConsensusWindow(match.id, { status: "DISPUTED" }, currentTx);
        }
        return { processed: true, outcomeType: "DISPUTED" };
      }
      return { processed: false };
    }

    if (consensus.type === "START_MAJORITY_PENDING") {
      if (!match.consensusWindow) {
        await repo.createMatchConsensusWindow(
          {
            matchId: match.id,
            proposedHomeScore: consensus.score.homeScore,
            proposedAwayScore: consensus.score.awayScore,
            dissentingRole: consensus.dissentingRole ?? null,
            opensAt: now,
            closesAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
            status: "OPEN",
          },
          currentTx,
        );
      }
      await repo.updateMatchStatus(match.id, "CONSENSUS_PENDING", currentTx);
      await notificationsService.recordOutboxEvent(
        `majority:pending:${match.id}`,
        "majority.pending",
        {
          matchId: match.id,
          dissentingRole: consensus.dissentingRole,
          homeCaptainId: match.homeCaptainId,
          awayCaptainId: match.awayCaptainId,
        },
        currentTx,
      );
      return { processed: true, outcomeType: "CONSENSUS_PENDING" };
    }

    if (consensus.type === "DISPUTED") {
      const reason = consensus.reason ?? "NO_AGREEMENT";
      await ensureSystemDispute(match.id, reason, currentTx);
      await repo.updateMatchStatus(match.id, "DISPUTED", currentTx);
      if (match.consensusWindow && match.consensusWindow.status === "OPEN") {
        await repo.updateMatchConsensusWindow(match.id, { status: "DISPUTED" }, currentTx);
      }
      await notificationsService.recordOutboxEvent(
        `result:disputed:${match.id}`,
        "result.disputed",
        {
          matchId: match.id,
          reason,
          homeCaptainId: match.homeCaptainId,
          awayCaptainId: match.awayCaptainId,
          pitchOwnerId: match.pitchOwnerId,
        },
        currentTx,
      );
      return { processed: true, outcomeType: "DISPUTED" };
    }

    if (consensus.type === "VERIFY_UNANIMOUS") {
      const gate = await bookingsService.assertBookingOutcomesPermitVerification(
        match.bookingId,
        currentTx,
      );
      if (gate.permitted) {
        if (!match.result) {
          await repo.createMatchResult(
            {
              matchId: match.id,
              homeScore: consensus.score.homeScore,
              awayScore: consensus.score.awayScore,
              verificationMethod: "UNANIMOUS",
              verifiedAt: now,
              verifiedById: null,
            },
            currentTx,
          );
        }
        await repo.updateMatchStatus(match.id, "VERIFIED", currentTx);
        await ratingsService.applyVerifiedResult(
          {
            matchId: match.id,
            homeTeamId: match.homeTeamId,
            awayTeamId: match.awayTeamId,
            homeScore: consensus.score.homeScore,
            awayScore: consensus.score.awayScore,
            verificationMethod: "UNANIMOUS",
          },
          currentTx,
        );
        await repo.markMatchResultRatingApplied(match.id, now, currentTx);
        return { processed: true, outcomeType: "VERIFIED_UNANIMOUS" };
      } else if (gate.status === "OUTCOME_CONFLICT") {
        await ensureSystemDispute(
          match.id,
          gate.reason ?? "Booking outcome conflict",
          currentTx,
        );
        await repo.updateMatchStatus(match.id, "DISPUTED", currentTx);
        if (match.consensusWindow && match.consensusWindow.status === "OPEN") {
          await repo.updateMatchConsensusWindow(match.id, { status: "DISPUTED" }, currentTx);
        }
        return { processed: true, outcomeType: "DISPUTED" };
      }
      return { processed: false };
    }

    return { processed: false };
  };

  let processedCount = 0;
  let verifiedCaptainsAgreedCount = 0;
  let consensusPendingCount = 0;
  let disputedCount = 0;

  if (tx) {
    const dueMatches = await repo.findMatchesDueForSubmissionDeadline(now, tx);
    for (const match of dueMatches) {
      const outcome = await processMatch(match.id, tx);
      if (outcome.processed) {
        processedCount++;
        if (outcome.outcomeType === "CAPTAINS_AGREED") verifiedCaptainsAgreedCount++;
        else if (outcome.outcomeType === "CONSENSUS_PENDING") {
          consensusPendingCount++;
          await tryEnqueueLifecycleJob(
            "consensus-finalization",
            match.id,
            new Date(now.getTime() + 24 * 60 * 60 * 1000),
          );
        }
        else if (outcome.outcomeType === "DISPUTED") disputedCount++;
      }
    }
  } else {
    const dueMatches = await repo.findMatchesDueForSubmissionDeadline(now);
    for (const match of dueMatches) {
      const outcome = await withTransaction(async (matchTx) => {
        return processMatch(match.id, matchTx);
      });
      if (outcome.processed) {
        processedCount++;
        if (outcome.outcomeType === "CAPTAINS_AGREED") verifiedCaptainsAgreedCount++;
        else if (outcome.outcomeType === "CONSENSUS_PENDING") {
          consensusPendingCount++;
          await tryEnqueueLifecycleJob(
            "consensus-finalization",
            match.id,
            new Date(now.getTime() + 24 * 60 * 60 * 1000),
          );
        }
        else if (outcome.outcomeType === "DISPUTED") disputedCount++;
      }
    }
  }

  return {
    processedCount,
    verifiedCaptainsAgreedCount,
    consensusPendingCount,
    disputedCount,
  };
}

/**
 * Automatically finalizes due consensus windows after closesAt.
 *
 * Rules:
 * - No dispute before closesAt verifies MAJORITY.
 * - Retry-safe / idempotent.
 */
export async function finalizeConsensusWindows(
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<{ finalizedCount: number }> {
  const finalizeWindow = async (
    matchId: string,
    currentTx: RepositoryContext,
  ): Promise<boolean> => {
    const currentWindow = await repo.findMatchConsensusWindow(matchId, currentTx);
    if (!currentWindow || currentWindow.status !== "OPEN") {
      return false;
    }

    if (now.getTime() < currentWindow.closesAt.getTime()) {
      return false;
    }

    const match = await repo.findMatchWithConsensus(matchId, currentTx);
    if (!match) return false;

    // Check if any dispute was filed
    const hasDispute =
      Boolean(match.resultDisputes && match.resultDisputes.length > 0);
    if (hasDispute) {
      if (currentWindow.status === "OPEN") {
        await repo.updateMatchConsensusWindow(match.id, { status: "DISPUTED" }, currentTx);
      }
      return false;
    }

    const gate = await bookingsService.assertBookingOutcomesPermitVerification(
      match.bookingId,
      currentTx,
    );

    if (gate.status === "OUTCOME_CONFLICT") {
      await ensureSystemDispute(
        match.id,
        gate.reason ?? "Booking outcome conflict",
        currentTx,
      );
      await repo.updateMatchConsensusWindow(match.id, { status: "DISPUTED" }, currentTx);
      await repo.updateMatchStatus(match.id, "DISPUTED", currentTx);
      return false;
    }

    if (!gate.permitted) {
      return false;
    }

    if (!match.result) {
      await repo.createMatchResult(
        {
          matchId: match.id,
          homeScore: currentWindow.proposedHomeScore,
          awayScore: currentWindow.proposedAwayScore,
          verificationMethod: "MAJORITY",
          verifiedAt: now,
          verifiedById: null,
        },
        currentTx,
      );
    }

    await repo.updateMatchConsensusWindow(match.id, { status: "VERIFIED" }, currentTx);
    await repo.updateMatchStatus(match.id, "VERIFIED", currentTx);
    await ratingsService.applyVerifiedResult(
      {
        matchId: match.id,
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        homeScore: currentWindow.proposedHomeScore,
        awayScore: currentWindow.proposedAwayScore,
        verificationMethod: "MAJORITY",
      },
      currentTx,
    );
    await repo.markMatchResultRatingApplied(match.id, now, currentTx);
    metrics.incrementCounter("result_verification_method", { method: "MAJORITY" });
    logLifecycleTransition({
      matchId: match.id,
      transition: "match.verified",
      previousState: match.status,
      nextState: "VERIFIED",
      metadata: { verificationMethod: "MAJORITY" },
    });
    return true;
  };

  let finalizedCount = 0;

  if (tx) {
    const dueWindows = await repo.findDueConsensusWindows(now, tx);
    for (const win of dueWindows) {
      const finalized = await finalizeWindow(win.matchId, tx);
      if (finalized) finalizedCount++;
    }
  } else {
    const dueWindows = await repo.findDueConsensusWindows(now);
    for (const win of dueWindows) {
      const finalized = await withTransaction(async (winTx) => {
        return finalizeWindow(win.matchId, winTx);
      });
      if (finalized) finalizedCount++;
    }
  }

  return { finalizedCount };
}

/**
 * Allows the dissenting role to POST a reason during an OPEN majority window (Milestone 11 - Task 05).
 *
 * Rules:
 * - Match must exist.
 * - Only the snapshotted home captain, away captain, or pitch owner can dispute.
 * - Majority consensus window must exist and be in OPEN status.
 * - Window deadline (closesAt) must not have passed.
 * - Only the dissenting role can dispute the proposed majority result.
 *   (If window opened with dissentingRole null, the missing non-agreeing role is permitted).
 * - Creates an immutable MatchResultDispute with status OPEN.
 * - Transitions consensus window status to DISPUTED and match status to DISPUTED.
 * - Idempotent for identical reason retried by the same dissenting actor.
 */
export async function disputeMatchResult(
  actorId: string,
  matchId: string,
  input: DisputeMatchResultInput,
  now: Date = new Date(),
): Promise<MatchResultDisputeDto> {
  const parsed = disputeMatchResultInputSchema.parse(input);

  const match = await repo.findMatchWithConsensus(matchId);
  if (!match) {
    throw new HttpError(404, "Match not found", "NOT_FOUND");
  }

  // 1. Authorize actor
  let role: MatchResultSubmitterRole | null = null;
  if (actorId === match.homeCaptainId) {
    role = "HOME_CAPTAIN";
  } else if (actorId === match.awayCaptainId) {
    role = "AWAY_CAPTAIN";
  } else if (actorId === match.pitchOwnerId) {
    role = "PITCH_OWNER";
  }

  if (!role) {
    throw new HttpError(
      403,
      "Only the snapshotted home captain, away captain, or pitch owner can dispute match results",
      "FORBIDDEN",
    );
  }

  // 2. Check window state
  const window = match.consensusWindow;
  if (!window || window.status !== "OPEN") {
    throw new HttpError(
      409,
      "No open majority consensus window exists for this match",
      "STATE_CONFLICT",
    );
  }

  // 3. Check deadline
  if (now.getTime() >= window.closesAt.getTime()) {
    throw new HttpError(
      409,
      "Majority consensus window has closed",
      "STATE_CONFLICT",
    );
  }

  // 4. Check dissenting role
  let dissentingRole = window.dissentingRole;
  if (!dissentingRole) {
    const submittedRoles = new Set(match.resultSubmissions.map((s) => s.role));
    const allRoles: MatchResultSubmitterRole[] = [
      "HOME_CAPTAIN",
      "AWAY_CAPTAIN",
      "PITCH_OWNER",
    ];
    const missingRole = allRoles.find((r) => !submittedRoles.has(r));
    dissentingRole = missingRole ?? null;
  }

  if (dissentingRole && role !== dissentingRole) {
    throw new HttpError(
      403,
      `Only the dissenting role (${dissentingRole}) can dispute the proposed majority result`,
      "FORBIDDEN",
    );
  }

  // 5. Idempotent check
  const existingOpenDispute = match.resultDisputes.find(
    (d) => d.status === "OPEN" && d.openedById === actorId,
  );
  if (existingOpenDispute) {
    if (existingOpenDispute.reason === parsed.reason) {
      return toMatchResultDisputeDto(existingOpenDispute);
    }
    throw new HttpError(
      409,
      "An open dispute with a different reason already exists for this match",
      "STATE_CONFLICT",
    );
  }

  const result = await withTransaction(async (tx) => {
    const dispute = await repo.createMatchResultDispute(
      {
        matchId,
        openedById: actorId,
        reason: parsed.reason,
        status: "OPEN",
      },
      tx,
    );

    await repo.updateMatchConsensusWindow(
      matchId,
      {
        status: "DISPUTED",
        ...(window.dissentingRole ? {} : { dissentingRole: role }),
      },
      tx,
    );
    await repo.updateMatchStatus(matchId, "DISPUTED", tx);

    await notificationsService.recordOutboxEvent(
      `result:disputed:${match.id}`,
      "result.disputed",
      {
        matchId: match.id,
        reason: parsed.reason,
        homeCaptainId: match.homeCaptainId,
        awayCaptainId: match.awayCaptainId,
        pitchOwnerId: match.pitchOwnerId,
      },
      tx,
    );

    metrics.incrementCounter("disputes", { type: "match_result" });
    logLifecycleTransition({
      actorId,
      matchId,
      transition: "match.dispute",
      previousState: match.status,
      nextState: "DISPUTED",
      metadata: { reason: parsed.reason },
    });

    return toMatchResultDisputeDto(dispute);
  });

  await tryEnqueueLifecycleJob("notification-delivery", `result:disputed:${matchId}`, new Date().toISOString());
  return result;
}

export function toMatchResultDisputeDetailedDto(
  d: repo.MatchResultDisputeWithRelations,
) {
  return {
    id: d.id,
    matchId: d.matchId,
    openedById: d.openedById ?? null,
    reason: d.reason,
    status: d.status as MatchResultDisputeStatus,
    resolutionNotes: d.resolutionNotes ?? null,
    resolvedAt: d.resolvedAt
      ? d.resolvedAt instanceof Date
        ? d.resolvedAt.toISOString()
        : String(d.resolvedAt)
      : null,
    resolvedById: d.resolvedById ?? null,
    resolvedHomeScore: d.resolvedHomeScore ?? null,
    resolvedAwayScore: d.resolvedAwayScore ?? null,
    createdAt:
      d.createdAt instanceof Date
        ? d.createdAt.toISOString()
        : String(d.createdAt),
    updatedAt:
      d.updatedAt instanceof Date
        ? d.updatedAt.toISOString()
        : String(d.updatedAt),
    openedBy: d.openedBy ?? null,
    resolvedBy: d.resolvedBy ?? null,
    match: d.match
      ? {
          id: d.match.id,
          bookingId: d.match.bookingId,
          startAt:
            d.match.startAt instanceof Date
              ? d.match.startAt.toISOString()
              : String(d.match.startAt),
          endAt:
            d.match.endAt instanceof Date
              ? d.match.endAt.toISOString()
              : String(d.match.endAt),
          format: d.match.format,
          status: d.match.status,
          homeTeam: d.match.homeTeam,
          awayTeam: d.match.awayTeam,
          homeCaptain: d.match.homeCaptain,
          awayCaptain: d.match.awayCaptain,
          pitchOwner: d.match.pitchOwner,
          booking: {
            id: d.match.booking.id,
            pitchId: d.match.booking.pitchId,
            pitch: d.match.booking.pitch,
            startAt:
              d.match.booking.startAt instanceof Date
                ? d.match.booking.startAt.toISOString()
                : String(d.match.booking.startAt),
            endAt:
              d.match.booking.endAt instanceof Date
                ? d.match.booking.endAt.toISOString()
                : String(d.match.booking.endAt),
          },
          resultSubmissions: d.match.resultSubmissions.map((s) => ({
            id: s.id,
            matchId: s.matchId,
            submitterUserId: s.submitterUserId,
            role: s.role,
            homeScore: s.homeScore,
            awayScore: s.awayScore,
            submittedAt:
              s.submittedAt instanceof Date
                ? s.submittedAt.toISOString()
                : String(s.submittedAt),
          })),
          result: d.match.result
            ? {
                id: d.match.result.id,
                matchId: d.match.result.matchId,
                homeScore: d.match.result.homeScore,
                awayScore: d.match.result.awayScore,
                verificationMethod: d.match.result.verificationMethod,
                verifiedAt:
                  d.match.result.verifiedAt instanceof Date
                    ? d.match.result.verifiedAt.toISOString()
                    : String(d.match.result.verifiedAt),
                verifiedById: d.match.result.verifiedById ?? null,
              }
            : null,
          consensusWindow: d.match.consensusWindow
            ? {
                id: d.match.consensusWindow.id,
                matchId: d.match.consensusWindow.matchId,
                proposedHomeScore: d.match.consensusWindow.proposedHomeScore,
                proposedAwayScore: d.match.consensusWindow.proposedAwayScore,
                dissentingRole: d.match.consensusWindow.dissentingRole,
                opensAt:
                  d.match.consensusWindow.opensAt instanceof Date
                    ? d.match.consensusWindow.opensAt.toISOString()
                    : String(d.match.consensusWindow.opensAt),
                closesAt:
                  d.match.consensusWindow.closesAt instanceof Date
                    ? d.match.consensusWindow.closesAt.toISOString()
                    : String(d.match.consensusWindow.closesAt),
                status: d.match.consensusWindow.status,
              }
            : null,
        }
      : null,
  };
}

export async function listMatchResultDisputes(filters?: {
  status?: MatchResultDisputeStatus;
}) {
  const disputes = await repo.findMatchResultDisputes(filters);
  return disputes.map(toMatchResultDisputeDetailedDto);
}

export async function resolveMatchResultDispute(
  resolverId: string,
  disputeId: string,
  input: ResolveMatchResultDisputeInput,
  now: Date = new Date(),
) {
  const trimmedReason = input.reason.trim();
  const existing = await repo.findMatchResultDisputeById(disputeId);
  if (!existing) {
    throw new HttpError(404, "Match result dispute not found", "NOT_FOUND");
  }

  // Idempotency check on already RESOLVED dispute
  if (existing.status === "RESOLVED") {
    if (
      existing.resolvedHomeScore === input.homeScore &&
      existing.resolvedAwayScore === input.awayScore &&
      existing.resolutionNotes === trimmedReason
    ) {
      return toMatchResultDisputeDetailedDto(existing);
    }
    throw new HttpError(
      409,
      "Dispute has already been resolved with different score or reason",
      "STATE_CONFLICT",
    );
  }

  const res = await withTransaction(async (tx) => {
    const fresh = await repo.findMatchResultDisputeById(disputeId, tx);
    if (!fresh) {
      throw new HttpError(404, "Match result dispute not found", "NOT_FOUND");
    }

    if (fresh.status === "RESOLVED") {
      if (
        fresh.resolvedHomeScore === input.homeScore &&
        fresh.resolvedAwayScore === input.awayScore &&
        fresh.resolutionNotes === trimmedReason
      ) {
        return toMatchResultDisputeDetailedDto(fresh);
      }
      throw new HttpError(
        409,
        "Dispute has already been resolved with different score or reason",
        "STATE_CONFLICT",
      );
    }

    // Gate verification check
    const gate = await bookingsService.assertBookingOutcomesPermitVerification(
      fresh.match.bookingId,
      tx,
    );
    if (!gate.permitted) {
      throw new HttpError(
        409,
        gate.reason ?? "Booking outcomes do not permit match verification",
        "STATE_CONFLICT",
      );
    }

    // 1. Update dispute with audit fields
    const updatedDispute = await repo.updateMatchResultDisputeResolution(
      {
        disputeId,
        resolverId,
        homeScore: input.homeScore,
        awayScore: input.awayScore,
        reason: trimmedReason,
        resolvedAt: now,
      },
      tx,
    );

    // 2. Create MatchResult with ADMIN_RESOLVED
    if (!fresh.match.result) {
      await repo.createMatchResult(
        {
          matchId: fresh.matchId,
          homeScore: input.homeScore,
          awayScore: input.awayScore,
          verificationMethod: "ADMIN_RESOLVED",
          verifiedAt: now,
          verifiedById: resolverId,
        },
        tx,
      );
    } else {
      if (
        fresh.match.result.homeScore !== input.homeScore ||
        fresh.match.result.awayScore !== input.awayScore
      ) {
        throw new HttpError(
          409,
          "Match already has a conflicting result verified",
          "STATE_CONFLICT",
        );
      }
    }

    // 3. Set Match status to VERIFIED
    await repo.updateMatchStatus(fresh.matchId, "VERIFIED", tx);

    // 4. Apply ratings atomically and mark rating applied on MatchResult
    await ratingsService.applyVerifiedResult(
      {
        matchId: fresh.matchId,
        homeTeamId: fresh.match.homeTeamId,
        awayTeamId: fresh.match.awayTeamId,
        homeScore: input.homeScore,
        awayScore: input.awayScore,
        verificationMethod: "ADMIN_RESOLVED",
      },
      tx,
    );
    await repo.markMatchResultRatingApplied(fresh.matchId, now, tx);

    await notificationsService.recordOutboxEvent(
      `result:resolved:${fresh.matchId}`,
      "result.resolved",
      {
        matchId: fresh.matchId,
        homeScore: input.homeScore,
        awayScore: input.awayScore,
        homeCaptainId: fresh.match.homeCaptainId,
        awayCaptainId: fresh.match.awayCaptainId,
        pitchOwnerId: fresh.match.pitchOwnerId,
      },
      tx,
    );

    metrics.incrementCounter("result_verification_method", { method: "ADMIN_RESOLVED" });
    logLifecycleTransition({
      actorId: resolverId,
      matchId: fresh.matchId,
      transition: "match.admin_resolved",
      previousState: fresh.match.status,
      nextState: "VERIFIED",
      metadata: { verificationMethod: "ADMIN_RESOLVED" },
    });

    return toMatchResultDisputeDetailedDto(updatedDispute);
  });

  await tryEnqueueLifecycleJob("notification-delivery", `result:resolved:${disputeId}`, new Date().toISOString());
  return res;
}

// ---------------------------------------------------------------------------
// Apply Match Result Ratings (M12-T03)
// ---------------------------------------------------------------------------

export async function applyMatchResultRatings(
  matchId: string,
  externalTx?: RepositoryContext,
) {
  const execute = async (tx: RepositoryContext) => {
    const match = await repo.findMatchWithConsensus(matchId, tx);
    if (!match) {
      throw new HttpError(404, "Match not found", "NOT_FOUND");
    }

    if (match.status === "CANCELLED") {
      throw new HttpError(
        409,
        "Cannot apply ratings for a cancelled match",
        "STATE_CONFLICT",
      );
    }

    if (match.status !== "VERIFIED") {
      throw new HttpError(
        409,
        `Cannot apply ratings for unverified match (current status: ${match.status})`,
        "STATE_CONFLICT",
      );
    }

    // Booking outcome gate check (no-show check)
    const gate = await bookingsService.assertBookingOutcomesPermitVerification(
      match.bookingId,
      tx,
    );
    if (!gate.permitted) {
      throw new HttpError(
        409,
        `Cannot apply ratings: booking outcome not permitted (${gate.reason})`,
        "STATE_CONFLICT",
      );
    }

    if (!match.result) {
      throw new HttpError(
        409,
        "Cannot apply ratings: match does not have a verified result",
        "STATE_CONFLICT",
      );
    }

    const histories = await ratingsService.applyVerifiedResult(
      {
        matchId: match.id,
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        homeScore: match.result.homeScore,
        awayScore: match.result.awayScore,
        verificationMethod: match.result.verificationMethod,
      },
      tx,
    );

    await repo.markMatchResultRatingApplied(match.id, new Date(), tx);

    return histories;
  };

  if (externalTx) {
    return execute(externalTx);
  }
  return withTransaction(execute);
}

// ---------------------------------------------------------------------------
// Reconciliation Service Functions (M13-T03)
// ---------------------------------------------------------------------------

export async function getActiveResultDeadlines(
  tx?: RepositoryContext,
): Promise<Array<{ resourceId: string; deadline: Date }>> {
  const items = await repo.findActiveMatchesForReconciliation(tx);
  return items.map((m) => ({
    resourceId: m.id,
    deadline: new Date(m.endAt.getTime() + 48 * 3600 * 1000),
  }));
}

export async function getActiveConsensusWindowDeadlines(
  tx?: RepositoryContext,
): Promise<Array<{ resourceId: string; deadline: Date }>> {
  const items = await repo.findActiveConsensusWindowsForReconciliation(tx);
  return items.map((w) => ({
    resourceId: w.matchId,
    deadline: w.closesAt,
  }));
}

// ---------------------------------------------------------------------------
// Match Lifecycle Notification Actions (M13-T04)
// ---------------------------------------------------------------------------

export async function sendMatchReminder(
  matchId: string,
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<void> {
  const execute = async (currentTx: RepositoryContext) => {
    const match = await repo.findMatchWithConsensus(matchId, currentTx);
    if (!match || match.status !== "SCHEDULED") return;
    await notificationsService.recordOutboxEvent(
      `match:reminder:${match.id}`,
      "match.reminder",
      {
        matchId: match.id,
        homeCaptainId: match.homeCaptainId,
        awayCaptainId: match.awayCaptainId,
      },
      currentTx,
    );
  };
  if (tx) {
    await execute(tx);
  } else {
    await withTransaction(execute);
  }
  await tryEnqueueLifecycleJob("notification-delivery", `match:reminder:${matchId}`, now.toISOString());
}

export async function requestMatchScores(
  matchId: string,
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<void> {
  const execute = async (currentTx: RepositoryContext) => {
    const match = await repo.findMatchWithConsensus(matchId, currentTx);
    if (!match) return;
    await notificationsService.recordOutboxEvent(
      `score:requested:${match.id}`,
      "score.requested",
      {
        matchId: match.id,
        homeCaptainId: match.homeCaptainId,
        awayCaptainId: match.awayCaptainId,
        pitchOwnerId: match.pitchOwnerId,
      },
      currentTx,
    );
  };
  if (tx) {
    await execute(tx);
  } else {
    await withTransaction(execute);
  }
  await tryEnqueueLifecycleJob("notification-delivery", `score:requested:${matchId}`, now.toISOString());
}

// ---------------------------------------------------------------------------
// Owner Score Submission & Dispute Service Functions (M13-T06)
// ---------------------------------------------------------------------------

export async function getPendingOwnerScoreMatches(
  ownerId: string,
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<repo.OwnerScoreMatchWithRelations[]> {
  return repo.findPendingOwnerScoreMatches(ownerId, now, tx);
}

export async function getOpenMatchResultDisputesForOwner(
  ownerId: string,
  tx?: RepositoryContext,
): Promise<repo.OwnerMatchResultDisputeWithRelations[]> {
  return repo.findOpenMatchResultDisputesForOwner(ownerId, tx);
}
