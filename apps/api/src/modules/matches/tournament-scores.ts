import { TOURNAMENT_DISPUTE_HOURS, type TournamentScoreInput } from "@footconnect/shared";
import { logLifecycleTransition } from "../../lib/observability";
import { tryEnqueueLifecycleJob } from "../../lib/queue";
import type { RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import * as bookingsService from "../bookings/bookings.service";
import * as notificationsService from "../notifications/notifications.service";
import * as repo from "./matches.repository";

/** What installed apps show when someone submits the score of a tournament match. */
export const TOURNAMENT_SCORE_MESSAGE = "This is a tournament match. The Pitch Owner enters its score.";

/**
 * The Pitch Owner's score of a tournament match (ADR 0012). The caller makes it count for the
 * tournament. Each Captain has until the time returned to dispute it, and then it's verified, once
 * the caller has queued that with `queueTournamentScore`.
 */
export async function enterTournamentScore(
  matchId: string,
  { homeScore, awayScore }: Pick<TournamentScoreInput, "homeScore" | "awayScore">,
  ownerId: string,
  now: Date,
  tx: RepositoryContext,
): Promise<Date> {
  await repo.lockMatch(matchId, tx);
  const match = (await repo.findMatchById(matchId, tx))!;
  if (now < match.endAt) {
    throw new HttpError(409, "The score can be entered once the match has ended", "STATE_CONFLICT");
  }
  if (match.status !== "SCHEDULED" && match.status !== "AWAITING_RESULTS") {
    throw new HttpError(409, `This match can't take a score: it's ${match.status}`, "STATE_CONFLICT");
  }

  const disputeBy = new Date(now.getTime() + TOURNAMENT_DISPUTE_HOURS * 3_600_000);
  await repo.createMatchResultSubmission(
    { matchId, submitterUserId: ownerId, role: "PITCH_OWNER", homeScore, awayScore, submittedAt: now },
    tx,
  );
  await repo.createMatchConsensusWindow(
    {
      matchId,
      proposedHomeScore: homeScore,
      proposedAwayScore: awayScore,
      dissentingRole: null,
      opensAt: now,
      closesAt: disputeBy,
      status: "OPEN",
    },
    tx,
  );
  await repo.updateMatchStatus(matchId, "CONSENSUS_PENDING", tx);
  await bookingsService.recordTournamentMatchPlayed(
    { bookingId: match.bookingId, ownerId, teamIds: [match.homeTeamId, match.awayTeamId] },
    now,
    tx,
  );
  await notificationsService.recordOutboxEvent(
    `score:submitted:${matchId}:PITCH_OWNER`,
    "score.submitted",
    {
      matchId,
      submitterRole: "OWNER",
      homeCaptainId: match.homeCaptainId,
      awayCaptainId: match.awayCaptainId,
      pitchOwnerId: match.pitchOwnerId,
      disputeBy: disputeBy.toISOString(),
    },
    tx,
  );
  logLifecycleTransition({
    actorId: ownerId,
    matchId,
    transition: "match.tournament_score",
    previousState: match.status,
    nextState: "CONSENSUS_PENDING",
  });
  return disputeBy;
}

/** Verifies the score once nobody can dispute it any more. */
export async function queueTournamentScore(matchId: string, disputeBy: Date): Promise<void> {
  await tryEnqueueLifecycleJob("consensus-finalization", matchId, disputeBy);
}
