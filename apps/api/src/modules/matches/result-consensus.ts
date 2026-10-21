import type { MatchResultSubmitterRole } from "@footconnect/shared";

export interface ResultSubmissionInput {
  role: MatchResultSubmitterRole;
  homeScore: number;
  awayScore: number;
  [key: string]: unknown;
}

export interface ConsensusScore {
  homeScore: number;
  awayScore: number;
}

export interface AwaitingSubmissionsResult {
  type: "AWAITING_SUBMISSIONS";
}

export interface VerifyUnanimousResult {
  type: "VERIFY_UNANIMOUS";
  score: ConsensusScore;
}

export interface StartMajorityPendingResult {
  type: "START_MAJORITY_PENDING";
  score: ConsensusScore;
  dissentingRole: MatchResultSubmitterRole | null;
}

export interface VerifyCaptainsAgreedResult {
  type: "VERIFY_CAPTAINS_AGREED";
  score: ConsensusScore;
}

export interface DisputedResult {
  type: "DISPUTED";
  reason: "ALL_DIFFERENT" | "NO_AGREEMENT";
}

export type ConsensusEvaluation =
  | AwaitingSubmissionsResult
  | VerifyUnanimousResult
  | StartMajorityPendingResult
  | VerifyCaptainsAgreedResult
  | DisputedResult;

function scoresEqual(
  a: { homeScore: number; awayScore: number },
  b: { homeScore: number; awayScore: number },
): boolean {
  return a.homeScore === b.homeScore && a.awayScore === b.awayScore;
}

/**
 * Evaluates three-party result consensus across HOME_CAPTAIN, AWAY_CAPTAIN, and PITCH_OWNER.
 *
 * Rules:
 * - three equal verifies unanimous;
 * - three with two equal starts majority with score and dissentingRole;
 * - three different disputes with reason ALL_DIFFERENT;
 * - before deadline any missing role waits (AWAITING_SUBMISSIONS);
 * - after deadline matching captains with missing owner verifies CAPTAINS_AGREED;
 * - after deadline two matching with one missing captain starts majority (dissentingRole: null);
 * - fewer than two matching after deadline disputes with reason NO_AGREEMENT.
 *
 * Does not rely on submission array order.
 */
export function evaluateConsensus(
  submissions: ResultSubmissionInput[],
  deadlinePassed: boolean,
): ConsensusEvaluation {
  const byRole = new Map<MatchResultSubmitterRole, ResultSubmissionInput>();
  for (const sub of submissions) {
    byRole.set(sub.role, sub);
  }

  const homeSub = byRole.get("HOME_CAPTAIN");
  const awaySub = byRole.get("AWAY_CAPTAIN");
  const ownerSub = byRole.get("PITCH_OWNER");

  const presentSubmissions = [homeSub, awaySub, ownerSub].filter(
    (s): s is ResultSubmissionInput => Boolean(s),
  );
  const count = presentSubmissions.length;

  // Case 1: All three roles have submitted
  if (count === 3 && homeSub && awaySub && ownerSub) {
    const homeAwayMatch = scoresEqual(homeSub, awaySub);
    const homeOwnerMatch = scoresEqual(homeSub, ownerSub);
    const awayOwnerMatch = scoresEqual(awaySub, ownerSub);

    // Three equal verifies unanimous
    if (homeAwayMatch && homeOwnerMatch) {
      return {
        type: "VERIFY_UNANIMOUS",
        score: { homeScore: homeSub.homeScore, awayScore: homeSub.awayScore },
      };
    }

    // Three with two equal starts majority
    if (homeAwayMatch) {
      return {
        type: "START_MAJORITY_PENDING",
        score: { homeScore: homeSub.homeScore, awayScore: homeSub.awayScore },
        dissentingRole: "PITCH_OWNER",
      };
    }

    if (homeOwnerMatch) {
      return {
        type: "START_MAJORITY_PENDING",
        score: { homeScore: homeSub.homeScore, awayScore: homeSub.awayScore },
        dissentingRole: "AWAY_CAPTAIN",
      };
    }

    if (awayOwnerMatch) {
      return {
        type: "START_MAJORITY_PENDING",
        score: { homeScore: awaySub.homeScore, awayScore: awaySub.awayScore },
        dissentingRole: "HOME_CAPTAIN",
      };
    }

    // Three different disputes
    return {
      type: "DISPUTED",
      reason: "ALL_DIFFERENT",
    };
  }

  // Case 2: Fewer than three roles have submitted
  // Before deadline any missing role waits
  if (!deadlinePassed) {
    return {
      type: "AWAITING_SUBMISSIONS",
    };
  }

  // After deadline processing:
  // Matching captains with missing owner verifies CAPTAINS_AGREED
  if (homeSub && awaySub && !ownerSub && scoresEqual(homeSub, awaySub)) {
    return {
      type: "VERIFY_CAPTAINS_AGREED",
      score: { homeScore: homeSub.homeScore, awayScore: homeSub.awayScore },
    };
  }

  // Two matching with one missing captain starts majority
  if (homeSub && ownerSub && !awaySub && scoresEqual(homeSub, ownerSub)) {
    return {
      type: "START_MAJORITY_PENDING",
      score: { homeScore: homeSub.homeScore, awayScore: homeSub.awayScore },
      dissentingRole: null,
    };
  }

  if (awaySub && ownerSub && !homeSub && scoresEqual(awaySub, ownerSub)) {
    return {
      type: "START_MAJORITY_PENDING",
      score: { homeScore: awaySub.homeScore, awayScore: awaySub.awayScore },
      dissentingRole: null,
    };
  }

  // Fewer than two matching after deadline disputes with NO_AGREEMENT
  return {
    type: "DISPUTED",
    reason: "NO_AGREEMENT",
  };
}
