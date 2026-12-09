import {
  matchScoreSchema,
  resolveDisputeInputSchema,
  resolveMatchResultDisputeInputSchema,
  type AdminBookingOutcomeDispute,
  type AdminMatchResultDispute,
  type BookingTeamOutcomeType,
  type MatchResultSubmitterRole,
  type ResolveDisputeInput,
  type ResolveMatchResultDisputeInput,
} from "@footconnect/shared";
import { isStateConflict } from "./apiErrors";

export type DisputeStatusFilter = "OPEN" | undefined;

export const DISPUTE_REASON_MAX = 500;
const INVALID_REASON_MESSAGE = "Resolution reason is required (1-500 characters).";

export const BOOKING_OUTCOME_LEGEND: readonly {
  outcome: BookingTeamOutcomeType;
  title: string;
  effect: string;
  detail: string;
  optionLabel: string;
  tone: "success" | "warning" | "destructive" | "neutral";
}[] = [
  {
    outcome: "COMPLETED",
    title: "COMPLETED",
    effect: "+4 quarter-points",
    detail: "100% full match credit",
    optionLabel: "COMPLETED (+4 quarter-points, 100%)",
    tone: "success",
  },
  {
    outcome: "LATE_CANCELLATION",
    title: "LATE CANCELLATION",
    effect: "+1 quarter-point",
    detail: "25% partial match credit",
    optionLabel: "LATE_CANCELLATION (+1 quarter-point, 25%)",
    tone: "warning",
  },
  {
    outcome: "NO_SHOW",
    title: "NO SHOW",
    effect: "0 quarter-points",
    detail: "0% match credit (severe drop)",
    optionLabel: "NO_SHOW (0 quarter-points, 0%)",
    tone: "destructive",
  },
  {
    outcome: "EXCLUDED_OWNER_CANCELLATION",
    title: "OWNER CANCELLATION",
    effect: "Excluded Neutral",
    detail: "Not counted in reliability",
    optionLabel: "EXCLUDED_OWNER_CANCELLATION (Neutral / Excluded)",
    tone: "neutral",
  },
];

export const ADMIN_OUTCOME_OPTIONS: readonly {
  value: BookingTeamOutcomeType;
  label: string;
}[] = BOOKING_OUTCOME_LEGEND.map(({ outcome, optionLabel }) => ({
  value: outcome,
  label: optionLabel,
}));

/** Keeps the chosen dispute selected while it stays in the queue, otherwise defaults to the first row. */
export function pickSelectedDispute<T extends { id: string }>(
  disputes: readonly T[] | undefined,
  selectedId: string | null,
): T | undefined {
  if (!disputes || disputes.length === 0) return undefined;
  if (selectedId) {
    const match = disputes.find((item) => item.id === selectedId);
    if (match) return match;
  }
  return disputes[0];
}

/** Counts disputes still waiting for Admin adjudication. */
export function countOpenDisputes(disputes: readonly { status: string }[] | undefined): number {
  if (!disputes) return 0;
  return disputes.filter((item) => item.status === "OPEN").length;
}

export type ParseResult<T> = { ok: true; input: T } | { ok: false; error: string };

/** Validates and normalizes the Booking outcome adjudication form against the shared contract. */
export function parseBookingDisputeResolution(form: {
  outcome: BookingTeamOutcomeType;
  reason: string;
}): ParseResult<ResolveDisputeInput> {
  const parsed = resolveDisputeInputSchema.safeParse(form);
  if (!parsed.success) {
    return { ok: false, error: INVALID_REASON_MESSAGE };
  }
  return { ok: true, input: parsed.data };
}

/** Reads the adjudicated outcome stored on the Team's outcome row. */
export function getResolvedOutcomeLabel(dispute: AdminBookingOutcomeDispute): string {
  return dispute.teamOutcome?.type ?? "RESOLVED";
}

/** Validates and normalizes the match result adjudication form against the shared contract. */
export function parseMatchDisputeResolution(form: {
  homeScore: number;
  awayScore: number;
  reason: string;
}): ParseResult<ResolveMatchResultDisputeInput> {
  if (!matchScoreSchema.safeParse(form.homeScore).success || !matchScoreSchema.safeParse(form.awayScore).success) {
    return { ok: false, error: "Scores must be valid integers between 0 and 99." };
  }
  const parsed = resolveMatchResultDisputeInputSchema.safeParse(form);
  if (!parsed.success) {
    return { ok: false, error: INVALID_REASON_MESSAGE };
  }
  return { ok: true, input: parsed.data };
}

/** Names the party that submitted a match score, using Team names when available. */
export function getMatchSubmitterLabel(
  role: MatchResultSubmitterRole,
  match?: Pick<NonNullable<AdminMatchResultDispute["match"]>, "homeTeam" | "awayTeam"> | null,
): string {
  switch (role) {
    case "HOME_CAPTAIN":
      return match?.homeTeam ? `${match.homeTeam.name} Captain` : "Home Captain";
    case "AWAY_CAPTAIN":
      return match?.awayTeam ? `${match.awayTeam.name} Captain` : "Away Captain";
    case "PITCH_OWNER":
      return "Pitch Owner";
  }
}

/** Identifies who opened a match result dispute (`openedById === null` means the consensus check opened it). */
export function getMatchDisputeOpenerLabel(
  dispute: Pick<AdminMatchResultDispute, "openedById" | "openedBy">,
): string {
  if (dispute.openedBy?.displayName) return dispute.openedBy.displayName;
  return dispute.openedById === null ? "System (All Different)" : "Participant";
}

/** Extracts the Pitch name and city for a disputed match without exposing nested Booking relations to views. */
export function getMatchDisputePitch(dispute: AdminMatchResultDispute): { name: string; city: string } {
  const pitch = dispute.match?.booking?.pitch;
  return {
    name: pitch?.name ?? "Pitch",
    city: pitch?.city ?? "Algiers",
  };
}

/** Formats dispute adjudication errors without losing the Admin's form input. */
export function disputeResolutionErrorMessage(error: unknown, fallback: string): string {
  if (isStateConflict(error)) {
    return "This dispute was already resolved with a different decision. The queue has been refreshed.";
  }
  return error instanceof Error ? error.message : fallback;
}
