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
  DELETED_PLAYER_NAME,
  MATCH_RESULT_SUBMISSION_WINDOW_HOURS,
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
import {
  isReminderDue,
  pendingReminders,
  REMINDER_HOURS,
  reminderTime,
  type DueAction,
} from "../../lib/reminders";
import * as bookingsService from "../bookings/bookings.service";
import * as notificationsService from "../notifications/notifications.service";
import { evaluateConsensus } from "./result-consensus";
import { ensureSystemDispute, lineupPlayerIds, verifyMatchResult } from "./result-verification";
import { prisma } from "../../lib/prisma";
import { withTransaction, type RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import * as ratingsService from "../ratings/ratings.service";
import * as teamsService from "../teams/teams.service";
import * as tournamentsService from "../tournaments/tournaments.service";
import * as usersService from "../users/users.service";
import { captainScoreDeadline, scoreRequestAt, submitCaptainScore } from "./captain-scores";
import { wasKnownInTime } from "./kick-off-lineups";
import {
  announceCancellations,
  announceMatch,
  announceMove,
  messageTimes,
  reminderKeys,
  tournamentsOf,
  type MatchCancellation,
} from "./match-messages";
import * as repo from "./matches.repository";
import * as repliesService from "./replies/replies.service";
import { assertPlayForThisTeam } from "./tournament-lineups";
import { TOURNAMENT_SCORE_MESSAGE } from "./tournament-scores";
import type {
  MatchLineupSnapshotWithPlayers,
  MatchWithDetail,
  MatchWithParticipants,
} from "./matches.repository";

export { getActiveLineupLocks, keepLineupsAtKickOff } from "./kick-off-lineups";
export {
  announceMatches,
  getActiveMatchReminders,
  getActiveReplyReminders,
  sendMatchReminder,
  sendReplyReminder,
} from "./match-messages";
export * from "./replies/replies.service";
export {
  askCaptainsForScore,
  endCaptainScores,
  getActiveCaptainScoreDeadlines,
  getActiveScoreRequests,
  getScoreRequests,
  queueCaptainScoreDeadline,
  requestMatchScores,
} from "./captain-scores";
export {
  enterTournamentNoShow,
  enterTournamentScore,
  getTournamentMatchesToScore,
  queueTournamentScore,
} from "./tournament-scores";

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
      latitude: m.booking.pitch.lat,
      longitude: m.booking.pitch.lng,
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

/** The same for a list, with the tournament of each match that has one. */
async function toMatchSummaries(matches: MatchWithDetail[]): Promise<MatchSummary[]> {
  const tournaments = await tournamentsOf(matches);
  return matches.map((match) => ({
    ...toMatchSummary(match),
    tournament: tournaments.get(match.id),
  }));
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

  const isTournament = Boolean(m.booking.tournamentMatchId);
  const canCancel =
    isScheduled && beforeEnd && !isTournament && (isHomeCaptain || isAwayCaptain || isPitchOwner || isAdmin);
  // The score follows the submit rule: open from the scheduled end until the
  // consensus window closes, or the submission window ends when there is none.
  const window = m.consensusWindow;
  const windowDeadline = window?.status === "OPEN" ? window.closesAt : null;
  const takesScore =
    isScheduled || m.status === "AWAITING_RESULTS" || (m.status === "CONSENSUS_PENDING" && !!windowDeadline);
  const submissionDeadline = new Date(endAtDate.getTime() + MATCH_RESULT_SUBMISSION_WINDOW_HOURS * 3600 * 1000);
  const scoreDeadline = takesScore ? (windowDeadline ?? submissionDeadline) : null;
  // In a tournament, the deadline is the one to dispute the Pitch Owner's score, or the Captains'
  // to give it when the Pitch Owner forgot.
  const captainsDeadline = captainScoreDeadline(m);
  const resultDeadline = isTournament ? (windowDeadline ?? captainsDeadline) : scoreDeadline;
  const windowStillOpen =
    m.status !== "CONSENSUS_PENDING" || (!!window && now.getTime() < window.closesAt.getTime());
  const canSubmitResult = isTournament
    ? (isHomeCaptain || isAwayCaptain) && !!captainsDeadline && now < captainsDeadline
    : !beforeEnd && takesScore && windowStillOpen && isCaptain;
  const canDispute = isTournament
    ? (isHomeCaptain || isAwayCaptain) && !!windowDeadline && now < windowDeadline
    : !beforeStart && (isCaptain || isAdmin);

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
      resultDeadline: resultDeadline?.toISOString() ?? null,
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

/** A Captain's score, from the match's scheduled end. */
function scoreAction(endAt: Date): DueAction {
  return {
    from: endAt,
    deadline: new Date(endAt.getTime() + MATCH_RESULT_SUBMISSION_WINDOW_HOURS * 3600 * 1000),
    hoursBefore: REMINDER_HOURS.submitScore,
  };
}

/** What the jobs of a match just scheduled need to know about it. */
export interface NewMatch {
  id: string;
  startAt: Date;
  endAt: Date;
  createdAt: Date;
}

/**
 * Queues everything that happens to a scheduled match on its own. All at once: each job waits
 * up to two seconds for an unreachable Redis, and the caller's transaction is open meanwhile.
 */
async function enqueueMatchJobs(match: NewMatch) {
  const action = scoreAction(match.endAt);
  const remindAt = reminderTime(action);
  await Promise.all([
    tryEnqueueLifecycleJob("lineup-lock", match.id, match.startAt),
    enqueueReminders(match),
    tryEnqueueLifecycleJob("result-deadline", match.id, action.deadline),
    remindAt && tryEnqueueLifecycleJob("score-reminder", match.id, remindAt),
  ]);
}

async function enqueueReminders(match: NewMatch) {
  const { matchReminder, replyReminder } = messageTimes(match);
  await Promise.all([
    tryEnqueueLifecycleJob("match-reminder", match.id, matchReminder),
    replyReminder && tryEnqueueLifecycleJob("reply-reminder", match.id, replyReminder),
  ]);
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

    await announceMatch(match.id, tx);
    await enqueueMatchJobs(match);
    return toScheduledMatchSummary(match);
  } catch (err: unknown) {
    const concurrent = await repo.findMatchByBookingId(input.bookingId, tx);
    if (concurrent) {
      await enqueueMatchJobs(concurrent);
      return toScheduledMatchSummary(concurrent);
    }
    throw err;
  }
}

/**
 * Schedules the matches of Bookings made in the same transaction, together: a draw has up to 24.
 * `now` is when those were confirmed. The caller tells the Players, with `announceMatches` unless
 * another message does, and once that commits queues their jobs with `queueMatchJobs`.
 */
export async function scheduleMatches(
  matches: (Pick<ScheduleMatchInput, "bookingId" | "pitchOwnerId" | "format"> & {
    homeTeamId: string;
    awayTeamId: string;
    startAt: Date;
    endAt: Date;
  })[],
  now: Date,
  tx: RepositoryContext,
): Promise<NewMatch[]> {
  const teamIds = [...new Set(matches.flatMap(({ homeTeamId, awayTeamId }) => [homeTeamId, awayTeamId]))];
  const captainIds = await teamsService.getActiveCaptainIds(teamIds, tx);
  const scheduled = await repo.createScheduledMatches(
    matches.map((match) => ({
      ...match,
      homeCaptainId: captainIds.get(match.homeTeamId)!,
      awayCaptainId: captainIds.get(match.awayTeamId)!,
      createdAt: now,
    })),
    tx,
  );
  return scheduled;
}

/**
 * Another time for a scheduled match, whose Booking has moved already. Both Teams are told. The
 * reminders sent about the old one are forgotten, so they go out again for the new one. The caller
 * queues them with `queueMatchJobs`.
 */
export async function moveScheduledMatch(
  matchId: string,
  { startAt, endAt, reason }: { startAt: Date; endAt: Date; reason: string },
  tx: RepositoryContext,
): Promise<NewMatch> {
  await repo.lockMatch(matchId, tx);
  const match = (await repo.findMatchWithConsensus(matchId, tx))!;
  // The Captains, then an Admin, can have been asked for its score, if its Teams were only known
  // after its time. Until someone gives one, it may not have been played.
  const isAsked = match.status === "AWAITING_RESULTS" || match.status === "DISPUTED";
  if (match.status !== "SCHEDULED" && !(isAsked && match.resultSubmissions.length === 0)) {
    throw new HttpError(409, `This match can't be moved: it's ${match.status}`, "CONFLICT");
  }
  await repo.moveMatch(matchId, { startAt, endAt }, tx);
  await notificationsService.forgetReminders([...reminderKeys(matchId), `result:disputed:${matchId}`], tx);
  await announceMove(matchId, reason, new Date(), tx);
  return { id: matchId, startAt, endAt, createdAt: match.createdAt };
}

/** Queues the jobs of tournament matches just scheduled or moved. Their Pitch Owner enters the score. */
export async function queueMatchJobs(matches: NewMatch[]): Promise<void> {
  await Promise.all(
    matches.flatMap((match) => [
      wasKnownInTime(match) && tryEnqueueLifecycleJob("lineup-lock", match.id, match.startAt),
      enqueueReminders(match),
      tryEnqueueLifecycleJob("score-request", match.id, scoreRequestAt(match)),
    ]),
  );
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

/** Whether a Team has another match, scheduled or under way, at any moment of this time. */
export function hasMatchBetween(
  teamId: string,
  time: { startAt: Date; endAt: Date; exceptMatchId?: string },
  tx: RepositoryContext,
): Promise<boolean> {
  return repo.hasMatchBetween(teamId, time, tx);
}

/** A Team's scheduled matches that start in from..to, in order. */
export async function getScheduledMatchesOfTeam(
  teamId: string,
  from: Date,
  to: Date,
): Promise<{ id: string; startAt: Date; endAt: Date; opponentName: string }[]> {
  const matches = await repo.findMatchesForViewer({
    where: {
      status: "SCHEDULED",
      startAt: { gte: from, lte: to },
      OR: [{ homeTeamId: teamId }, { awayTeamId: teamId }],
    },
    orderBy: { startAt: "asc" },
  });
  return matches.map(({ id, startAt, endAt, homeTeamId, homeTeam, awayTeam }) => ({
    id,
    startAt,
    endAt,
    opponentName: (homeTeamId === teamId ? awayTeam : homeTeam).name,
  }));
}

/**
 * Cancels a match by its bookingId in the provided transaction.
 */
export async function cancelMatchByBookingId(
  bookingId: string,
  cancellation: MatchCancellation,
  tx: RepositoryContext,
): Promise<ScheduledMatchSummary | null> {
  const updated = await repo.updateMatchStatusByBookingId(bookingId, "CANCELLED", tx);
  if (updated) await announceCancellations([updated.id], cancellation, tx);
  return updated ? toScheduledMatchSummary(updated) : null;
}

/** The same for Bookings cancelled together. */
export async function cancelMatchesByBookingIds(
  bookingIds: string[],
  cancellation: MatchCancellation,
  tx: RepositoryContext,
): Promise<void> {
  if (bookingIds.length === 0) return;
  await announceCancellations(await repo.cancelMatchesByBookingIds(bookingIds, tx), cancellation, tx);
}

/**
 * Gets detailed match view with viewer permission validation.
 * Player access requires active membership in either participating team, or having been
 * rated in the match: they keep it after leaving the Team, to view only (Spec 18);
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
    // The Team they were rated for comes first: they may have joined the opponent since.
    let teamId = await ratingsService.getRatedTeamId(matchId, actorId);
    if (!teamId) {
      const activeMembership = await prisma.teamMembership.findFirst({
        where: {
          userId: actorId,
          teamId: { in: [match.homeTeamId, match.awayTeamId] },
          status: "ACTIVE",
        },
      });
      teamId = activeMembership?.teamId ?? null;
    }
    if (teamId) {
      userRoleInMatch = teamId === match.homeTeamId ? "HOME_PLAYER" : "AWAY_PLAYER";
    }
  }

  if (!userRoleInMatch) {
    throw new HttpError(
      403,
      "You do not have permission to view this match fixture",
      "FORBIDDEN",
    );
  }

  const detail = toMatchDetail(match, actorId, actorRoles, userRoleInMatch, now);
  detail.viewerReplies = (await repliesService.getViewerReplies(actorId, [match])).get(matchId);
  detail.tournament = (await tournamentsOf([match])).get(matchId);
  if (match.status === "VERIFIED") {
    const [changes, viewerPlayerRating] = await Promise.all([
      ratingsService.getMatchRatingChanges(matchId),
      ratingsService.getPlayerMatchChange(matchId, actorId),
    ]);
    detail.homeTeam = { ...detail.homeTeam, ...changes.get(match.homeTeamId) };
    detail.awayTeam = { ...detail.awayTeam, ...changes.get(match.awayTeamId) };
    detail.viewerPlayerRating = viewerPlayerRating;
  }
  return detail;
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
  const [viewerReplies, summaries] = await Promise.all([
    repliesService.getViewerReplies(actorId, items),
    toMatchSummaries(items),
  ]);

  return {
    items: summaries.map((match) => ({ ...match, viewerReplies: viewerReplies.get(match.id) })),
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
    items: await toMatchSummaries(items),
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
  now?: Date,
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

  const assertBeforeStart = ({ startAt, status }: { startAt: Date; status: MatchStatus }) => {
    if (status === "CANCELLED") throw new HttpError(409, "This match is cancelled", "CONFLICT");
    if ((now ?? new Date()) >= new Date(startAt)) {
      throw new HttpError(
        409,
        "Lineup submission is closed after match start",
        "CONFLICT",
      );
    }
  };
  assertBeforeStart(match);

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
    // Since the checks above, the match may have kicked off, moved, been cancelled or got another Lineup.
    await repo.lockMatch(matchId, tx);
    const current = (await repo.findMatchById(matchId, tx))!;
    assertBeforeStart(current);
    const latest = await repo.findLatestLineupSnapshot(matchId, teamId, tx);
    if (latest?.id !== existing?.id) {
      throw new HttpError(
        409,
        "The match already has another Lineup for this Team. Reload the match to see it.",
        "CONFLICT",
      );
    }

    const players = slots.map(({ userId }) => ({
      userId,
      displayName: memberMap.get(userId)?.displayName ?? "This Player",
    }));
    await assertPlayForThisTeam(current, { teamId, players }, now ?? new Date(), tx);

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
  now?: Date,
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
 *   active member of home or away team, or a Player rated in the match. Otherwise 403.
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

    if (
      !isHomePlayer &&
      !isAwayPlayer &&
      !(await ratingsService.getRatedTeamId(matchId, actorId))
    ) {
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
    shootout: shootoutOf(s),
    submittedAt:
      s.submittedAt instanceof Date
        ? s.submittedAt.toISOString()
        : String(s.submittedAt),
  };
}

const shootoutOf = ({ homeShootout, awayShootout }: { homeShootout: number | null; awayShootout: number | null }) =>
  homeShootout === null || awayShootout === null ? null : { homeScore: homeShootout, awayScore: awayShootout };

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
  const { tournamentMatchId } = existing.booking;
  if (tournamentMatchId) {
    if (role === "PITCH_OWNER" || !existing.scoreRequestedAt) {
      throw new HttpError(409, TOURNAMENT_SCORE_MESSAGE, "CONFLICT");
    }
    // Repeating it is safe without the key: a Captain's score never changes.
    await queueMatchJobs(await submitCaptainScore({ matchId, tournamentMatchId, actorId }, parsedInput, now));
    return getMatchResultViewerState(actorId, matchId);
  }
  if (parsedInput.shootout) {
    throw new HttpError(422, "Only a knockout match of a tournament has a shootout", "CONDITIONS_VIOLATION");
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
        submitBy: scoreAction(match.endAt).deadline.toISOString(),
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
      const verified = await verifyMatchResult(
        { match, score: consensus.score, method: "UNANIMOUS", now },
        tx,
      );
      if (verified.outcome === "VERIFIED") {
        nextStatus = "VERIFIED";
        createdResultRecord = verified.result;
        updatedWindowRecord = verified.consensusWindow;
      } else if (verified.outcome === "DISPUTED") {
        nextStatus = "DISPUTED";
        createdDisputeRecord = verified.dispute;
        updatedWindowRecord = verified.consensusWindow;
      } else if (match.status === "SCHEDULED") {
        await repo.updateMatchStatus(matchId, "AWAITING_RESULTS", tx);
        nextStatus = "AWAITING_RESULTS";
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
    const canView = actorId && (
      await teamsService.isActiveTeamMember(match.homeTeamId, actorId, tx) ||
      await teamsService.isActiveTeamMember(match.awayTeamId, actorId, tx) ||
      await ratingsService.getRatedTeamId(matchId, actorId, tx)
    );
    if (!canView) throw new HttpError(403, "Forbidden", "FORBIDDEN");
  }

  const { tournamentMatchId } = match.booking;
  // While the Captains are asked for the score, theirs is hidden from the other like in any match.
  const isPitchOwnersScore = match.status !== "AWAITING_RESULTS";
  return formatMatchResultViewerState({
    matchId,
    tournament: tournamentMatchId && isPitchOwnersScore
      ? { shootout: await tournamentsService.getShootout(tournamentMatchId, tx) }
      : null,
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

    if (consensus.type === "VERIFY_CAPTAINS_AGREED" || consensus.type === "VERIFY_UNANIMOUS") {
      const method = consensus.type === "VERIFY_UNANIMOUS" ? "UNANIMOUS" : "CAPTAINS_AGREED";
      const verified = await verifyMatchResult(
        { match, score: consensus.score, method, now },
        currentTx,
      );
      if (verified.outcome === "GATE_PENDING") return { processed: false };
      if (verified.outcome === "DISPUTED") return { processed: true, outcomeType: "DISPUTED" };
      return {
        processed: true,
        outcomeType: method === "UNANIMOUS" ? "VERIFIED_UNANIMOUS" : "CAPTAINS_AGREED",
      };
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
 * - No dispute before closesAt verifies MAJORITY, or PITCH_OWNER for a tournament match (ADR 0012).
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
    await repo.lockMatch(matchId, currentTx); // a dispute waits, or is seen below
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

    const verified = await verifyMatchResult(
      {
        match: { ...match, consensusWindow: currentWindow },
        score: {
          homeScore: currentWindow.proposedHomeScore,
          awayScore: currentWindow.proposedAwayScore,
        },
        method: match.booking.tournamentMatchId ? "PITCH_OWNER" : "MAJORITY",
        now,
      },
      currentTx,
    );
    if (verified.outcome !== "VERIFIED") return false;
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
 * - In a tournament the score is the Pitch Owner's, so either Captain can dispute it (ADR 0012).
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
  // Locked first: the other Captain, the deadline or a new Captain can come before this.
  return withTransaction(async (tx) => {
    await repo.lockMatch(matchId, tx);
    return disputeLockedMatch(actorId, matchId, parsed, now, tx);
  });
}

async function disputeLockedMatch(
  actorId: string,
  matchId: string,
  parsed: DisputeMatchResultInput,
  now: Date,
  tx: RepositoryContext,
): Promise<MatchResultDisputeDto> {
  const match = await repo.findMatchWithConsensus(matchId, tx);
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
  const isTournament = Boolean(match.booking.tournamentMatchId);
  if (isTournament && role === "PITCH_OWNER") {
    throw new HttpError(403, "Only a Captain can dispute the Pitch Owner's score", "FORBIDDEN");
  }

  // 2. Idempotent check, first: their dispute closed the window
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

  // 3. Check window state
  const tooLate = isTournament ? "This score can't be disputed any more" : null;
  const window = match.consensusWindow;
  if (!window || window.status !== "OPEN") {
    throw new HttpError(
      409,
      tooLate ?? "No open majority consensus window exists for this match",
      "STATE_CONFLICT",
    );
  }

  // 4. Check deadline
  if (now.getTime() >= window.closesAt.getTime()) {
    throw new HttpError(
      409,
      tooLate ?? "Majority consensus window has closed",
      "STATE_CONFLICT",
    );
  }

  // 5. Check dissenting role
  let dissentingRole = window.dissentingRole;
  if (!dissentingRole && !isTournament) {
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
            shootout: shootoutOf(s),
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

  const { tournamentMatchId } = existing.match.booking;
  if (input.shootout && !tournamentMatchId) {
    throw new HttpError(422, "Only a knockout match of a tournament has a shootout", "CONDITIONS_VIOLATION");
  }
  const isSameResolution = async (dispute: typeof existing, tx?: RepositoryContext): Promise<boolean> => {
    if (
      dispute.resolvedHomeScore !== input.homeScore ||
      dispute.resolvedAwayScore !== input.awayScore ||
      dispute.resolutionNotes !== trimmedReason
    ) {
      return false;
    }
    if (!input.shootout || !tournamentMatchId) return true;
    const shootout = await tournamentsService.getShootout(tournamentMatchId, tx);
    return shootout?.homeScore === input.shootout.homeScore && shootout.awayScore === input.shootout.awayScore;
  };

  // Idempotency check on already RESOLVED dispute
  if (existing.status === "RESOLVED") {
    if (await isSameResolution(existing)) return toMatchResultDisputeDetailedDto(existing);
    throw new HttpError(
      409,
      "Dispute has already been resolved with different score or reason",
      "STATE_CONFLICT",
    );
  }

  let scheduled: NewMatch[] = [];
  const res = await withTransaction(async (tx) => {
    const deleted = await usersService.getDeletedUserIds(
      existing.openedById ? [existing.openedById] : [],
      tx,
    );
    const tournamentLocks = tournamentMatchId
      ? await tournamentsService.lockForCorrection(tournamentMatchId, tx)
      : null;
    const fresh = await repo.findMatchResultDisputeById(disputeId, tx);
    if (!fresh) {
      throw new HttpError(404, "Match result dispute not found", "NOT_FOUND");
    }

    if (fresh.status === "RESOLVED") {
      if (await isSameResolution(fresh, tx)) return toMatchResultDisputeDetailedDto(fresh);
      throw new HttpError(
        409,
        "Dispute has already been resolved with different score or reason",
        "STATE_CONFLICT",
      );
    }

    // Nobody said who came if neither the Pitch Owner nor the Captains gave the score.
    if (tournamentMatchId) {
      const { bookingId, pitchOwnerId, homeTeamId, awayTeamId } = fresh.match;
      const attendance = { bookingId, ownerId: pitchOwnerId, teamIds: [homeTeamId, awayTeamId] };
      await bookingsService.recordTournamentMatchPlayed(attendance, now, tx);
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
        openingReason: deleted.size > 0 ? usersService.ERASED_TEXT : undefined,
        disputeId,
        resolverId,
        homeScore: input.homeScore,
        awayScore: input.awayScore,
        reason: trimmedReason,
        resolvedAt: now,
      },
      tx,
    );

    // 2. The tournament's other matches, before verifying locks its Lineups: none can be locked after that
    if (tournamentMatchId && tournamentLocks) {
      const { reason: _reason, ...score } = input;
      scheduled = await tournamentsService.saveScore(
        resolverId,
        tournamentMatchId,
        score,
        tournamentLocks,
        tx,
      );
    }

    // 3. Verify (MatchResult, status, Elo, metric, log); the gate was checked above
    await verifyMatchResult(
      {
        match: fresh.match,
        score: { homeScore: input.homeScore, awayScore: input.awayScore },
        method: "ADMIN_RESOLVED",
        verifiedById: resolverId,
        now,
      },
      tx,
    );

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

    return toMatchResultDisputeDetailedDto(updatedDispute);
  });
  await queueMatchJobs(scheduled);

  return res;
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

export async function getActiveScoreReminders(
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<Array<{ resourceId: string; deadline: Date }>> {
  const items = await repo.findActiveMatchesForReconciliation(tx);
  return pendingReminders(
    items.map((m) => ({ resourceId: m.id, ...scoreAction(m.endAt) })),
    now,
  );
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

/** Reminds each Captain whose Team hasn't submitted its score. Does nothing unless it is due now. */
export async function sendScoreReminders(
  matchId: string,
  clock: () => Date = () => new Date(),
  tx?: RepositoryContext,
): Promise<{ sentCount: number }> {
  const execute = async (currentTx: RepositoryContext) => {
    // A Team without Players keeps its last Captain on a match under way. Asked before locking,
    // in the order a deletion takes its locks.
    const captains = await repo.findMatchById(matchId, currentTx);
    if (!captains) return { sentCount: 0 };
    const deleted = await usersService.getDeletedUserIds(
      [captains.homeCaptainId, captains.awayCaptainId],
      currentTx,
    );
    // Submitting a score waits for this lock.
    await repo.lockMatch(matchId, currentTx);
    const now = clock(); // the deadline can pass while waiting for the lock
    const match = await repo.findMatchWithTeamsAndSubmissions(matchId, currentTx);
    if (!match || (match.status !== "SCHEDULED" && match.status !== "AWAITING_RESULTS")) return { sentCount: 0 };
    if (match.booking.tournamentMatchId) return { sentCount: 0 }; // the Pitch Owner enters its score
    const action = scoreAction(match.endAt);
    if (!isReminderDue(action, now)) return { sentCount: 0 };

    let sentCount = 0;
    for (const side of [
      { role: "HOME_CAPTAIN", captainId: match.homeCaptainId, opponent: match.awayTeam },
      { role: "AWAY_CAPTAIN", captainId: match.awayCaptainId, opponent: match.homeTeam },
    ]) {
      if (deleted.has(side.captainId) || match.resultSubmissions.some((s) => s.role === side.role)) continue;
      const sent = await notificationsService.sendReminder(
        `score:reminder:${matchId}:${side.role}`,
        {
          eventType: "score.reminder",
          recipientUserId: side.captainId,
          deadline: action.deadline.toISOString(),
          matchId,
          opponentTeamName: side.opponent.name,
        },
        now,
        currentTx,
      );
      if (sent) sentCount++;
    }
    return { sentCount };
  };
  return tx ? execute(tx) : withTransaction(execute);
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

export interface CaptainResultAction {
  kind: "score" | "majority";
  matchId: string;
  bookingId: string;
  teamId: string;
  teamName: string;
  opponentTeamId: string;
  opponentTeamName: string;
  deadline: Date;
  /** When the action became due: the match's scheduled end. */
  createdAt: Date;
}

/**
 * The score actions a Captain has on matches past their scheduled end:
 * - "score" while their side hasn't submitted, until the consensus window
 *   closes (or 48 h after the end when no window is open);
 * - "majority" while a consensus window is open and their side is the one
 *   that dissented, until it closes.
 */
export async function getCaptainResultActions(
  userId: string,
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<CaptainResultAction[]> {
  const matches = await repo.findCaptainResultMatches(userId, now, tx);
  const actions: CaptainResultAction[] = [];
  for (const m of matches) {
    const sides = [
      { role: "HOME_CAPTAIN", captainId: m.homeCaptainId, team: m.homeTeam, other: m.awayTeam },
      { role: "AWAY_CAPTAIN", captainId: m.awayCaptainId, team: m.awayTeam, other: m.homeTeam },
    ] as const;
    for (const side of sides) {
      if (side.captainId !== userId) continue;
      const base = {
        matchId: m.id,
        bookingId: m.bookingId,
        teamId: side.team.id,
        teamName: side.team.name,
        opponentTeamId: side.other.id,
        opponentTeamName: side.other.name,
        createdAt: m.endAt,
      };
      const window = m.consensusWindow;
      if (window?.status === "OPEN" && window.dissentingRole === side.role) {
        if (now.getTime() < window.closesAt.getTime()) {
          actions.push({ ...base, kind: "majority", deadline: window.closesAt });
        }
        continue;
      }
      const submitted = m.resultSubmissions.some((s) => s.role === side.role);
      if (submitted) continue;
      const deadline = window?.closesAt ?? captainScoreDeadline(m) ??
        new Date(m.endAt.getTime() + MATCH_RESULT_SUBMISSION_WINDOW_HOURS * 3600 * 1000);
      if (now.getTime() < deadline.getTime()) {
        actions.push({ ...base, kind: "score", deadline });
      }
    }
  }
  return actions;
}

export async function getOpenMatchResultDisputesForOwner(
  ownerId: string,
  tx?: RepositoryContext,
): Promise<repo.OwnerMatchResultDisputeWithRelations[]> {
  return repo.findOpenMatchResultDisputesForOwner(ownerId, tx);
}

/** Every Verified Result with the Lineups it counts, in no particular order. */
export async function getVerifiedLineups(tx?: RepositoryContext): Promise<ratingsService.RatedMatch[]> {
  const matches = await repo.findVerifiedLineups(tx);
  return matches.flatMap(({ id, homeTeamId, awayTeamId, result, lineupSnapshots }) => {
    if (!result) return [];
    return [
      {
        matchId: id,
        homeTeamId,
        awayTeamId,
        ...result,
        homePlayerIds: lineupPlayerIds(lineupSnapshots, homeTeamId),
        awayPlayerIds: lineupPlayerIds(lineupSnapshots, awayTeamId),
      },
    ];
  });
}

export async function getVerifiedAppearancesBatch(
  userIds: string[],
  tx?: RepositoryContext,
): Promise<Map<string, number>> {
  if (userIds.length === 0) return new Map();
  const counts = await repo.countVerifiedAppearancesByUserIds(userIds, tx);
  return new Map(counts.map(row => [row.userId, row._count._all]));
}

// ---------------------------------------------------------------------------
// A deleted account (Spec 20)
// ---------------------------------------------------------------------------

/**
 * Makes a Team's unfinished matches the new Captain's. A match otherwise keeps the Captain it was
 * scheduled with: deletion is the one exception (ADR 0008).
 */
export function handOverMatches(
  { teamId, fromUserId, toUserId }: teamsService.CaptainHandover,
  tx: RepositoryContext,
): Promise<void> {
  return repo.reassignUnfinishedMatches(teamId, fromUserId, toUserId, tx);
}

/**
 * Takes a Player out of Lineups still to be played, and leaves "Deleted player" in the others.
 * Their Replies go.
 * What they wrote goes too, except the reason of a dispute still open.
 */
export async function eraseMatchTraces(
  userId: string,
  now: Date,
  tx: RepositoryContext,
): Promise<void> {
  await repliesService.deleteRepliesOf(userId, tx);
  await repo.removeFromUpcomingLineups(userId, now, tx);
  await repo.eraseLineupPlayer(userId, DELETED_PLAYER_NAME, tx);
  await repo.eraseMatchTexts(userId, usersService.ERASED_TEXT, tx);
}
