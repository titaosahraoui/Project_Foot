import {
  OUTCOME_QUARTER_POINTS,
  type BookingOutcomeDisputeStatus,
  type BookingTeamOutcomeState,
  type BookingTeamOutcomeType,
} from "@footconnect/shared";

export type ReliabilityLabel = "NEW" | "RELIABLE" | "AT_RISK";

export interface ReliabilityOutcomeInput {
  type?: BookingTeamOutcomeType | string | null;
  state?: BookingTeamOutcomeState | string | null;
  dispute?: {
    status?: BookingOutcomeDisputeStatus | string | null;
  } | null;
  [key: string]: unknown;
}

export type ReliabilityOutcome =
  | ReliabilityOutcomeInput
  | BookingTeamOutcomeType
  | string;

export interface ReliabilityCalculationResult {
  label: ReliabilityLabel;
  percentage: number | null;
  completed: number;
  lateCancellations: number;
  noShows: number;
  resolvedCount: number;
  earnedQuarterPoints: number;
}

export const RELIABILITY_MIN_RESOLVED_COUNT = 3;
export const RELIABILITY_THRESHOLD_PERCENTAGE = 80;

/**
 * Checks whether an outcome corresponds to an owner cancellation, which must be excluded.
 */
function isOwnerCancellation(type?: string | null): boolean {
  if (!type) return false;
  const normalized = type.toUpperCase();
  return (
    normalized === "EXCLUDED_OWNER_CANCELLATION" ||
    normalized === "OWNER_CANCELLATION" ||
    normalized === "CANCELLED_BY_OWNER"
  );
}

/**
 * Checks whether an outcome is unresolved or disputed.
 * Unresolved (e.g. PENDING_RESPONSE) and DISPUTED states are excluded.
 */
function isUnresolvedOrDisputed(
  state?: string | null,
  dispute?: { status?: string | null } | null,
): boolean {
  if (dispute && dispute.status) {
    const disputeStatus = dispute.status.toUpperCase();
    if (disputeStatus === "OPEN") {
      return true;
    }
  }

  if (!state) {
    return false;
  }

  const normalizedState = state.toUpperCase();
  return (
    normalizedState === "PENDING_RESPONSE" ||
    normalizedState === "PENDING" ||
    normalizedState === "DISPUTED" ||
    normalizedState === "OPEN" ||
    normalizedState === "UNRESOLVED"
  );
}

/**
 * Calculates transparent team reliability metrics based on booking team outcomes.
 *
 * Excludes owner cancellations and unresolved/disputed rows.
 * If resolvedCount < 3, percentage is null and label is "NEW".
 * Otherwise percentage = round(100 * earnedQuarterPoints / (resolvedCount * 4)).
 * Use "RELIABLE" for percentage >= 80 and "AT_RISK" below 80.
 * Counts are always visible.
 */
export function calculateReliability(
  outcomes?: Iterable<ReliabilityOutcome> | null,
): ReliabilityCalculationResult {
  let completed = 0;
  let lateCancellations = 0;
  let noShows = 0;
  let earnedQuarterPoints = 0;

  if (outcomes) {
    for (const outcome of outcomes) {
      if (!outcome) continue;

      let type: string | undefined | null;
      let state: string | undefined | null;
      let dispute: { status?: string | null } | undefined | null;

      if (typeof outcome === "string") {
        type = outcome;
      } else if (typeof outcome === "object") {
        type = outcome.type;
        state = outcome.state;
        dispute = outcome.dispute;
      }

      if (!type) continue;

      // 1. Exclude owner cancellations
      if (isOwnerCancellation(type)) {
        continue;
      }

      // 2. Exclude unresolved / disputed rows
      if (isUnresolvedOrDisputed(state, dispute)) {
        continue;
      }

      // 3. Process scorable outcome types
      const normalizedType = type.toUpperCase();
      if (normalizedType === "COMPLETED") {
        completed += 1;
        earnedQuarterPoints += OUTCOME_QUARTER_POINTS.COMPLETED;
      } else if (normalizedType === "LATE_CANCELLATION") {
        lateCancellations += 1;
        earnedQuarterPoints += OUTCOME_QUARTER_POINTS.LATE_CANCELLATION;
      } else if (normalizedType === "NO_SHOW") {
        noShows += 1;
        earnedQuarterPoints += OUTCOME_QUARTER_POINTS.NO_SHOW;
      } else {
        // Unknown or non-scorable type
        continue;
      }
    }
  }

  const resolvedCount = completed + lateCancellations + noShows;

  if (resolvedCount < RELIABILITY_MIN_RESOLVED_COUNT) {
    return {
      label: "NEW",
      percentage: null,
      completed,
      lateCancellations,
      noShows,
      resolvedCount,
      earnedQuarterPoints,
    };
  }

  const percentage = Math.round(
    (100 * earnedQuarterPoints) / (resolvedCount * 4),
  );
  const label: ReliabilityLabel =
    percentage >= RELIABILITY_THRESHOLD_PERCENTAGE ? "RELIABLE" : "AT_RISK";

  return {
    label,
    percentage,
    completed,
    lateCancellations,
    noShows,
    resolvedCount,
    earnedQuarterPoints,
  };
}
