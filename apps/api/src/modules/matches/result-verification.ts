import type { ResultVerificationMethod } from "@footconnect/shared";
import { logLifecycleTransition, metrics } from "../../lib/observability";
import type { RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import * as bookingsService from "../bookings/bookings.service";
import * as notificationsService from "../notifications/notifications.service";
import * as ratingsService from "../ratings/ratings.service";
import { keepLineupsAtKickOff } from "./kick-off-lineups";
import * as repo from "./matches.repository";

type Dispute = repo.MatchWithConsensus["resultDisputes"][number];
type Window = repo.MatchWithConsensus["consensusWindow"];
type Result = repo.MatchWithConsensus["result"];

export type VerifyMatchResultOutcome =
  | { outcome: "VERIFIED"; result: Result; consensusWindow: Window }
  | { outcome: "DISPUTED"; dispute: Dispute; consensusWindow: Window }
  | { outcome: "GATE_PENDING" };

export interface VerifyMatchResultInput {
  match: Pick<
    repo.MatchWithConsensus,
    | "id"
    | "bookingId"
    | "status"
    | "homeTeamId"
    | "awayTeamId"
    | "homeCaptainId"
    | "awayCaptainId"
    | "pitchOwnerId"
    | "result"
    | "consensusWindow"
  >;
  score: { homeScore: number; awayScore: number };
  method: ResultVerificationMethod;
  verifiedById?: string | null;
  now: Date;
}

export async function ensureSystemDispute(
  matchId: string,
  reason: string,
  tx: RepositoryContext,
): Promise<Dispute> {
  const existing = await repo.findOpenMatchResultDispute(matchId, tx);
  if (existing) return existing;
  return repo.createMatchResultDispute(
    { matchId, openedById: null, reason, status: "OPEN" },
    tx,
  );
}

/** Who a match's current Lineups name for a Team. Empty when it kept none. */
export function lineupPlayerIds(
  lineups: { teamId: string; players: { userId: string }[] }[],
  teamId: string,
): string[] {
  return lineups.find((l) => l.teamId === teamId)?.players.map((p) => p.userId) ?? [];
}

/**
 * The one path to a Verified Result: Booking outcome gate (skipped for
 * ADMIN_RESOLVED, whose caller owns it), MatchResult, status, Elo, metric, log.
 * Safe to call twice: pass a Match re-read in `tx` and the second call changes nothing.
 */
export async function verifyMatchResult(
  { match, score, method, verifiedById = null, now }: VerifyMatchResultInput,
  tx: RepositoryContext,
): Promise<VerifyMatchResultOutcome> {
  // Callers pass a Match read inside `tx`; a retry re-reads it and finds the result already there.
  let window = match.consensusWindow;
  const windowOpen = window?.status === "OPEN";

  if (method !== "ADMIN_RESOLVED") {
    const gate = await bookingsService.assertBookingOutcomesPermitVerification(
      match.bookingId,
      tx,
    );
    if (!gate.permitted) {
      if (gate.status !== "OUTCOME_CONFLICT") return { outcome: "GATE_PENDING" };

      const reason = gate.reason ?? "Booking outcome conflict";
      const dispute = await ensureSystemDispute(match.id, reason, tx);
      await repo.updateMatchStatus(match.id, "DISPUTED", tx);
      if (windowOpen) {
        window = await repo.updateMatchConsensusWindow(match.id, { status: "DISPUTED" }, tx);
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
      return { outcome: "DISPUTED", dispute, consensusWindow: window };
    }
  }

  let result = match.result;
  if (result && (result.homeScore !== score.homeScore || result.awayScore !== score.awayScore)) {
    throw new HttpError(
      409,
      "Match already has a conflicting result verified",
      "STATE_CONFLICT",
    );
  }
  // Normally done at kick-off. Repeated in case the worker was down, while the match is still open.
  if (!result?.ratingAppliedAt) await keepLineupsAtKickOff(match.id, now, tx);
  if (!result) {
    result = await repo.createMatchResult(
      {
        matchId: match.id,
        ...score,
        verificationMethod: method,
        verifiedAt: now,
        verifiedById,
      },
      tx,
    );
  }

  await repo.updateMatchStatus(match.id, "VERIFIED", tx);
  if (windowOpen) {
    window = await repo.updateMatchConsensusWindow(match.id, { status: "VERIFIED" }, tx);
  }

  if (!result.ratingAppliedAt) {
    const lineups = await repo.findCurrentLineupsByMatchId(match.id, tx);
    await ratingsService.applyVerifiedResult(
      {
        matchId: match.id,
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        ...score,
        verificationMethod: method,
        homePlayerIds: lineupPlayerIds(lineups, match.homeTeamId),
        awayPlayerIds: lineupPlayerIds(lineups, match.awayTeamId),
      },
      tx,
    );
    result = (await repo.markMatchResultRatingApplied(match.id, now, tx)) ?? result;
    metrics.incrementCounter("result_verification_method", { method });
    logLifecycleTransition({
      actorId: verifiedById ?? undefined,
      matchId: match.id,
      transition: method === "ADMIN_RESOLVED" ? "match.admin_resolved" : "match.verified",
      previousState: match.status,
      nextState: "VERIFIED",
      metadata: { verificationMethod: method },
    });
  }

  return { outcome: "VERIFIED", result, consensusWindow: window };
}
