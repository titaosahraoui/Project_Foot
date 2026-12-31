import { Worker, type ConnectionOptions, type Job, type Queue } from "bullmq";
import { logger } from "../lib/logger";
import { metrics, recordWorkerHeartbeat } from "../lib/observability";
import {
  enqueueLifecycleJob,
  tryEnqueueLifecycleJob,
  LIFECYCLE_QUEUE_NAME,
  parseRedisConnection,
  type LifecycleJobData,
  type LifecycleJobName,
} from "../lib/queue";
import * as bookingsService from "../modules/bookings/bookings.service";
import * as matchesService from "../modules/matches/matches.service";
import * as matchmakingService from "../modules/matchmaking/matchmaking.service";
import * as notificationsService from "../modules/notifications/notifications.service";
import * as tournamentsService from "../modules/tournaments/tournaments.service";

// ---------------------------------------------------------------------------
// Lifecycle Job Processor Router (M13-T02)
// 
// Worker handlers re-read PostgreSQL and call public services;
// they NEVER mutate repositories directly.
// ---------------------------------------------------------------------------

/**
 * Reminders go by the real time, not the job's: one that runs late, after the worker was down, must
 * see that the deadline has passed. Never earlier than the job's time, in case two clocks differ.
 */
function reminderClock(remindAt: Date): () => Date {
  return () => new Date(Math.max(Date.now(), remindAt.getTime()));
}

export async function handleLifecycleJob(
  job: Job<LifecycleJobData>,
): Promise<unknown> {
  const { jobName, resourceId, deadlineIso, payload } = job.data;
  const deadlineDate = new Date(deadlineIso);

  switch (jobName) {
    case "challenge-expiry": {
      return matchmakingService.expireDueChallenges(deadlineDate);
    }
    case "availability-expiry": {
      return matchmakingService.expireDueAvailability(deadlineDate);
    }
    case "booking-expiry": {
      return bookingsService.expireDueBookings(deadlineDate);
    }
    case "outcome-finalization": {
      return bookingsService.finalizeDueTeamOutcomes(deadlineDate);
    }
    case "lineup-lock": {
      // The real time: a late job also looks at the matches that have started since this one.
      return matchesService.keepLineupsAtKickOff(resourceId, reminderClock(deadlineDate)());
    }
    case "result-deadline": {
      return matchesService.processResultDeadlines(deadlineDate);
    }
    case "consensus-finalization": {
      return matchesService.finalizeConsensusWindows(deadlineDate);
    }
    case "match-reminder": {
      if (payload && typeof payload.recipientUserId === "string") {
        return notificationsService.createNotification({
          recipientUserId: payload.recipientUserId as string,
          type: (payload.type as string) || "MATCH_REMINDER",
          title: (payload.title as string) || "Upcoming Match Reminder",
          body: (payload.body as string) || "You have an upcoming match scheduled soon.",
          resourceType: "match",
          resourceId,
          eventKey: (payload.eventKey as string) || `match:${resourceId}:reminder:${deadlineIso}`,
        });
      }
      return matchesService.sendMatchReminder(resourceId, reminderClock(deadlineDate));
    }
    case "reply-reminder": {
      return matchesService.sendReplyReminder(resourceId, reminderClock(deadlineDate));
    }
    case "challenge-reminder": {
      return matchmakingService.sendChallengeReminder(resourceId, reminderClock(deadlineDate));
    }
    case "booking-request-reminder": {
      return bookingsService.sendBookingRequestReminder(resourceId, reminderClock(deadlineDate));
    }
    case "score-reminder": {
      return matchesService.sendScoreReminders(resourceId, reminderClock(deadlineDate));
    }
    // From here on, jobs go by the real time. One that runs late, after the worker was down, still
    // gives the Captains all of theirs.
    case "score-request": {
      return matchesService.requestMatchScores(resourceId);
    }
    case "captain-score-deadline": {
      return matchesService.endCaptainScores(resourceId);
    }
    case "tournament-entries-close": {
      return tournamentsService.closeEntries(resourceId);
    }
    case "tournament-draw": {
      return tournamentsService.drawOverdueTournament(resourceId);
    }
    case "tournament-withdrawal": {
      return tournamentsService.withdrawArchivedTeam(resourceId);
    }
    case "tournament-answer-deadline": {
      return tournamentsService.expireProposal(resourceId);
    }
    case "tournament-answer-reminder": {
      return tournamentsService.sendAnswerReminder(resourceId, reminderClock(deadlineDate));
    }
    default: {
      const exhaustiveCheck: never = jobName;
      throw new Error(`Unhandled lifecycle job name: ${exhaustiveCheck}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Worker Instance Factory
// ---------------------------------------------------------------------------

export function createLifecycleWorker(
  handler: (job: Job<LifecycleJobData>) => Promise<unknown> = handleLifecycleJob,
  connection: ConnectionOptions = parseRedisConnection(),
): Worker<LifecycleJobData> {
  const worker = new Worker<LifecycleJobData>(
    LIFECYCLE_QUEUE_NAME,
    async (job) => {
      await recordWorkerHeartbeat("lifecycle-worker");
      const stopTimer = metrics.startTimer("worker_job", { jobName: job.name });
      logger.info(
        { jobId: job.id, jobName: job.name, resourceId: job.data.resourceId },
        `Processing lifecycle job: ${job.name}`,
      );
      try {
        const result = await handler(job);
        logger.info(
          { jobId: job.id, jobName: job.name },
          `Completed lifecycle job: ${job.name}`,
        );
        return result;
      } finally {
        stopTimer();
      }
    },
    {
      connection,
      concurrency: 5,
    },
  );

  worker.on("failed", (job, err) => {
    metrics.incrementCounter("worker_failures", { jobName: job?.name ?? "unknown" });
    logger.error(
      { jobId: job?.id, jobName: job?.name, error: err.message, stack: err.stack },
      `Lifecycle job failed: ${job?.name}`,
    );
  });

  return worker;
}

// ---------------------------------------------------------------------------
// Startup Reconciliation Function (M13-T03)
//
// Queries due/incomplete deadlines through each public service
// and re-enqueues missing jobs; NEVER scans another module's tables directly.
// ---------------------------------------------------------------------------

export interface ReconciliationResult {
  enqueuedCount: number;
  deadlines: Array<{
    jobName: LifecycleJobName;
    resourceId: string;
    deadlineIso: string;
  }>;
}

export async function reconcileLifecycleDeadlines(
  now: Date = new Date(),
  queue?: Queue<LifecycleJobData>,
): Promise<ReconciliationResult> {
  const [
    availabilities,
    challenges,
    bookings,
    outcomes,
    lineupLocks,
    matchResults,
    consensusWindows,
    challengeReminders,
    bookingRequestReminders,
    scoreReminders,
    replyReminders,
    matchReminders,
    scoreRequests,
    captainScoreDeadlines,
    entryClosings,
    drawDeadlines,
    withdrawals,
    answerDeadlines,
    answerReminders,
  ] = await Promise.all([
    matchmakingService.getActiveAvailabilityDeadlines(),
    matchmakingService.getActiveChallengeDeadlines(),
    bookingsService.getActiveBookingDeadlines(),
    bookingsService.getActiveOutcomeDeadlines(),
    matchesService.getActiveLineupLocks(),
    matchesService.getActiveResultDeadlines(),
    matchesService.getActiveConsensusWindowDeadlines(),
    matchmakingService.getActiveChallengeReminders(now),
    bookingsService.getActiveBookingRequestReminders(now),
    matchesService.getActiveScoreReminders(now),
    matchesService.getActiveReplyReminders(now),
    matchesService.getActiveMatchReminders(now),
    matchesService.getActiveScoreRequests(),
    matchesService.getActiveCaptainScoreDeadlines(),
    tournamentsService.getActiveEntryClosings(),
    tournamentsService.getActiveDrawDeadlines(),
    tournamentsService.getActiveWithdrawals(now),
    tournamentsService.getActiveAnswerDeadlines(),
    tournamentsService.getActiveAnswerReminders(now),
  ]);

  const allJobs: Array<{
    jobName: LifecycleJobName;
    resourceId: string;
    deadline: Date;
  }> = [
    ...availabilities.map((a) => ({
      jobName: "availability-expiry" as const,
      resourceId: a.resourceId,
      deadline: a.deadline,
    })),
    ...challenges.map((c) => ({
      jobName: "challenge-expiry" as const,
      resourceId: c.resourceId,
      deadline: c.deadline,
    })),
    ...bookings.map((b) => ({
      jobName: "booking-expiry" as const,
      resourceId: b.resourceId,
      deadline: b.deadline,
    })),
    ...outcomes.map((o) => ({
      jobName: "outcome-finalization" as const,
      resourceId: o.resourceId,
      deadline: o.deadline,
    })),
    ...lineupLocks.map((l) => ({
      jobName: "lineup-lock" as const,
      resourceId: l.resourceId,
      deadline: l.deadline,
    })),
    ...matchResults.map((m) => ({
      jobName: "result-deadline" as const,
      resourceId: m.resourceId,
      deadline: m.deadline,
    })),
    ...consensusWindows.map((w) => ({
      jobName: "consensus-finalization" as const,
      resourceId: w.resourceId,
      deadline: w.deadline,
    })),
    ...challengeReminders.map((r) => ({ jobName: "challenge-reminder" as const, ...r })),
    ...bookingRequestReminders.map((r) => ({ jobName: "booking-request-reminder" as const, ...r })),
    ...scoreReminders.map((r) => ({ jobName: "score-reminder" as const, ...r })),
    ...replyReminders.map((r) => ({ jobName: "reply-reminder" as const, ...r })),
    ...matchReminders.map((r) => ({ jobName: "match-reminder" as const, ...r })),
    ...scoreRequests.map((r) => ({ jobName: "score-request" as const, ...r })),
    ...captainScoreDeadlines.map((r) => ({ jobName: "captain-score-deadline" as const, ...r })),
    ...entryClosings.map((r) => ({ jobName: "tournament-entries-close" as const, ...r })),
    ...drawDeadlines.map((r) => ({ jobName: "tournament-draw" as const, ...r })),
    ...withdrawals.map((r) => ({ jobName: "tournament-withdrawal" as const, ...r })),
    ...answerDeadlines.map((r) => ({ jobName: "tournament-answer-deadline" as const, ...r })),
    ...answerReminders.map((r) => ({ jobName: "tournament-answer-reminder" as const, ...r })),
  ];

  let enqueuedCount = 0;
  const deadlines: Array<{
    jobName: LifecycleJobName;
    resourceId: string;
    deadlineIso: string;
  }> = [];

  for (const item of allJobs) {
    const deadlineIso = item.deadline.toISOString();
    if (queue) {
      await enqueueLifecycleJob(item.jobName, item.resourceId, item.deadline, undefined, queue, now);
      enqueuedCount++;
    } else {
      const res = await tryEnqueueLifecycleJob(item.jobName, item.resourceId, item.deadline, undefined, undefined, now);
      if (res) enqueuedCount++;
    }
    deadlines.push({
      jobName: item.jobName,
      resourceId: item.resourceId,
      deadlineIso,
    });
  }

  logger.info(
    { totalDeadlines: allJobs.length, enqueuedCount },
    "Lifecycle deadline startup reconciliation completed.",
  );

  await recordWorkerHeartbeat("lifecycle-worker");

  // Process any pending outbox rows on startup
  try {
    await notificationsService.processOutbox(100, now);
  } catch (err) {
    logger.error({ err }, "Error processing outbox during startup reconciliation");
  }

  return {
    enqueuedCount,
    deadlines,
  };
}
