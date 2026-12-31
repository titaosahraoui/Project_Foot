import {
  TOURNAMENT_CAPTAINS_SCORE_HOURS,
  TOURNAMENT_SCORE_HOURS,
  type MatchResultSubmitterRole,
  type MatchStatus,
  type SubmitMatchResultInput,
  type TournamentMatch,
} from "@footconnect/shared";
import { logLifecycleTransition } from "../../lib/observability";
import { tryEnqueueLifecycleJob } from "../../lib/queue";
import { withTransaction, type RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import * as bookingsService from "../bookings/bookings.service";
import * as notificationsService from "../notifications/notifications.service";
import * as tournamentsService from "../tournaments/tournaments.service";
import * as repo from "./matches.repository";
import type { NewMatch } from "./matches.service";
import { ensureSystemDispute, verifyMatchResult } from "./result-verification";

/**
 * The score of a tournament match that the Pitch Owner forgot (ADR 0012). Twelve hours after the
 * match, both Captains are asked for it. If they agree, it counts. If they haven't twelve hours
 * later, an Admin decides. The Pitch Owner can still enter it until they agree.
 */

const HOUR_MS = 3_600_000;
const conflict = (message: string) => new HttpError(409, message, "CONFLICT");

/**
 * When a tournament match asks its Captains, if it has no score by then. One whose Teams were only
 * known after its time leaves the Pitch Owner as long to enter its score, or to move it.
 */
export const scoreRequestAt = ({ endAt, createdAt }: { endAt: Date; createdAt: Date }) =>
  new Date(Math.max(endAt.getTime(), createdAt.getTime()) + TOURNAMENT_SCORE_HOURS * HOUR_MS);

/** Until when the Captains can give the score, or null when nobody is asking them now. */
export function captainScoreDeadline(match: { status: MatchStatus; scoreRequestedAt: Date | null }): Date | null {
  if (match.status !== "AWAITING_RESULTS" || !match.scoreRequestedAt) return null;
  return new Date(match.scoreRequestedAt.getTime() + TOURNAMENT_CAPTAINS_SCORE_HOURS * HOUR_MS);
}

type MissingScore = NonNullable<TournamentMatch["missingScore"]>;

function toMissingScore(match: Awaited<ReturnType<typeof repo.findScoreRequests>>[number]): MissingScore {
  if (match.status === "DISPUTED") return { from: "ADMIN", by: null };
  const deadline = captainScoreDeadline(match);
  if (deadline) return { from: "CAPTAINS", by: deadline.toISOString() };
  return { from: "PITCH_OWNER", by: scoreRequestAt(match).toISOString() };
}

/** Who gives the score of each of these tournament matches without one, and whether a Captain has given theirs. */
export async function getScoreRequests(
  matchIds: string[],
): Promise<Map<string, { missingScore: MissingScore; isAnswered: boolean }>> {
  const matches = await repo.findScoreRequests(matchIds);
  return new Map(
    matches.map((match) => [
      match.id,
      { missingScore: toMissingScore(match), isAnswered: match._count.resultSubmissions > 0 },
    ]),
  );
}

export async function queueCaptainScoreDeadline(matchId: string): Promise<void> {
  const match = await repo.findMatchById(matchId);
  const deadline = match && captainScoreDeadline(match);
  if (deadline) await tryEnqueueLifecycleJob("captain-score-deadline", matchId, deadline);
}

/** Asks both Captains for the score. Once the caller has committed, it calls `queueCaptainScoreDeadline`. */
export async function askCaptainsForScore(matchId: string, now: Date, tx: RepositoryContext): Promise<void> {
  await repo.lockMatch(matchId, tx);
  const match = (await repo.findMatchById(matchId, tx))!;
  await repo.requestScore(matchId, now, tx);
  await notificationsService.recordOutboxEvent(
    `score:requested:${matchId}:${now.getTime()}`, // again if an Admin takes a no-show back
    "score.requested",
    { matchId, homeCaptainId: match.homeCaptainId, awayCaptainId: match.awayCaptainId, pitchOwnerId: match.pitchOwnerId },
    tx,
  );
  logLifecycleTransition({
    matchId,
    transition: "match.score_requested",
    previousState: match.status,
    nextState: "AWAITING_RESULTS",
  });
}

/** The lifecycle job. The Captains' time starts when they are asked, however late that is. */
export async function requestMatchScores(matchId: string): Promise<void> {
  await withTransaction(async (tx) => {
    await repo.lockMatch(matchId, tx);
    const now = new Date();
    const match = await repo.findMatchWithConsensus(matchId, tx);
    if (!match?.booking.tournamentMatchId || match.scoreRequestedAt) return;
    if (match.status !== "SCHEDULED" || now < scoreRequestAt(match)) return;
    await askCaptainsForScore(matchId, now, tx);
  });
  await queueCaptainScoreDeadline(matchId);
}

/** The lifecycle job. Leaves the score to an Admin once the Captains' time is up. */
export function endCaptainScores(matchId: string): Promise<void> {
  return withTransaction(async (tx) => {
    await repo.lockMatch(matchId, tx);
    const match = await repo.findMatchWithConsensus(matchId, tx);
    const deadline = match && captainScoreDeadline(match);
    if (!match || !deadline || new Date() < deadline) return;

    const reason = "NO_AGREEMENT";
    await ensureSystemDispute(matchId, reason, tx);
    await repo.updateMatchStatus(matchId, "DISPUTED", tx);
    await notificationsService.recordOutboxEvent(
      `result:disputed:${matchId}`,
      "result.disputed",
      {
        matchId,
        reason,
        homeCaptainId: match.homeCaptainId,
        awayCaptainId: match.awayCaptainId,
        pitchOwnerId: match.pitchOwnerId,
      },
      tx,
    );
    logLifecycleTransition({
      matchId,
      transition: "match.dispute",
      previousState: match.status,
      nextState: "DISPUTED",
      metadata: { reason },
    });
  });
}

const CAPTAINS: readonly MatchResultSubmitterRole[] = ["HOME_CAPTAIN", "AWAY_CAPTAIN"];

/**
 * One Captain's score. It stays hidden from the other, and counts at once when they agree, the
 * shootout included. When they don't, nothing happens until their time is up: the Pitch Owner may
 * still enter the score. The caller queues the jobs of the matches returned.
 */
export async function submitCaptainScore(
  { matchId, tournamentMatchId, actorId }: { matchId: string; tournamentMatchId: string; actorId: string },
  input: SubmitMatchResultInput,
  now: Date,
): Promise<NewMatch[]> {
  return withTransaction(async (tx) => {
    const locks = await tournamentsService.lockForCorrection(tournamentMatchId, tx);
    await repo.lockMatch(matchId, tx);
    const match = (await repo.findMatchWithConsensus(matchId, tx))!;
    const role = CAPTAINS[[match.homeCaptainId, match.awayCaptainId].indexOf(actorId)];
    if (!role) throw new HttpError(403, "Only the Captains of this match can give its score", "FORBIDDEN");

    const score = await tournamentsService.checkScore(tournamentMatchId, input, tx);
    const isSame = (other: typeof score) =>
      (Object.keys(score) as (keyof typeof score)[]).every((field) => score[field] === other[field]);
    const own = match.resultSubmissions.find((submission) => submission.role === role);
    if (own) {
      if (isSame(own)) return [];
      throw conflict("You have already given another score");
    }
    const deadline = captainScoreDeadline(match);
    if (!deadline || now >= deadline) throw conflict("The Captains can't give this match's score now");

    await repo.createMatchResultSubmission(
      { matchId, submitterUserId: actorId, role, submittedAt: now, ...score },
      tx,
    );
    await notificationsService.recordOutboxEvent(
      `score:submitted:${matchId}:${role}`,
      "score.submitted",
      {
        matchId,
        submitterRole: role === "HOME_CAPTAIN" ? "HOME" : "AWAY",
        homeCaptainId: match.homeCaptainId,
        awayCaptainId: match.awayCaptainId,
        pitchOwnerId: match.pitchOwnerId,
        submitBy: deadline.toISOString(),
      },
      tx,
    );
    const other = match.resultSubmissions.find((s) => s.role !== role && CAPTAINS.includes(s.role));
    if (!other || !isSame(other)) return [];

    await bookingsService.recordTournamentMatchPlayed(
      { bookingId: match.bookingId, ownerId: match.pitchOwnerId, teamIds: [match.homeTeamId, match.awayTeamId] },
      now,
      tx,
    );
    // Before verifying, which locks the tournament's Lineups: no other match can be locked after that.
    const scheduled = await tournamentsService.saveScore(actorId, tournamentMatchId, input, locks, tx);
    const { homeScore, awayScore } = score;
    await verifyMatchResult({ match, score: { homeScore, awayScore }, method: "CAPTAINS_AGREED", now }, tx);
    return scheduled;
  });
}

// ---- Jobs to queue again when the worker starts ----

export async function getActiveScoreRequests(): Promise<{ resourceId: string; deadline: Date }[]> {
  const matches = await repo.findUnscoredTournamentMatches({ isRequested: false });
  return matches.map((match) => ({ resourceId: match.id, deadline: scoreRequestAt(match) }));
}

export async function getActiveCaptainScoreDeadlines(): Promise<{ resourceId: string; deadline: Date }[]> {
  const matches = await repo.findUnscoredTournamentMatches({ isRequested: true });
  return matches.flatMap((match) => {
    const deadline = captainScoreDeadline(match);
    return deadline ? [{ resourceId: match.id, deadline }] : [];
  });
}
