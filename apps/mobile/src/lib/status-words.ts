import type { BookingTeamOutcomeState, BookingTeamOutcomeType } from "@footconnect/shared";

/** The statuses a Player sees, each shown as a word plus an icon, never colour alone. */
export type StatusKind = "waiting" | "confirmed" | "score-due" | "verified" | "disputed" | "closed";
export type StatusIconName =
  | "clock"
  | "circle-check"
  | "pen-line"
  | "shield-check"
  | "triangle-alert"
  | "circle-x";
export type StatusTone = "warning" | "success" | "destructive" | "muted";
export interface StatusStyle {
  icon: StatusIconName;
  tone: StatusTone;
  label: string;
}

const STATUS_STYLES: Record<StatusKind, StatusStyle> = {
  waiting: { icon: "clock", tone: "warning", label: "Waiting" },
  confirmed: { icon: "circle-check", tone: "success", label: "Confirmed" },
  "score-due": { icon: "pen-line", tone: "warning", label: "Score due" },
  verified: { icon: "shield-check", tone: "success", label: "Verified" },
  disputed: { icon: "triangle-alert", tone: "destructive", label: "Disputed" },
  closed: { icon: "circle-x", tone: "muted", label: "Cancelled" },
};

/** A status's icon, tone and default word. `StatusBadge` is the only place that shows one. */
export function statusStyle(kind: StatusKind): StatusStyle {
  return STATUS_STYLES[kind];
}

type OutcomeType = BookingTeamOutcomeType;
type OutcomeState = BookingTeamOutcomeState;

const OUTCOME_WORDS: Record<OutcomeType, { headline: string; effect: string }> = {
  COMPLETED: {
    headline: "The Pitch Owner reports the match was played.",
    effect: "It counts as a completed match for your reliability.",
  },
  LATE_CANCELLATION: {
    headline: "The Pitch Owner reports a late cancellation.",
    effect: "It counts as a quarter of a completed match for your reliability.",
  },
  NO_SHOW: {
    headline: "The Pitch Owner reports your Team didn't show up.",
    effect: "It counts as a no-show, which lowers your reliability.",
  },
  EXCLUDED_OWNER_CANCELLATION: {
    headline: "The Pitch Owner cancelled the Booking.",
    effect: "It doesn't count toward your reliability.",
  },
};

/** A Booking outcome in words: what the Pitch Owner reported, and what it does to reliability. */
export function outcomeWords(type: OutcomeType): { headline: string; effect: string } {
  return OUTCOME_WORDS[type];
}

const OUTCOME_STATUS: Record<OutcomeState, { kind: StatusKind; label: string }> = {
  PENDING_RESPONSE: { kind: "waiting", label: "Waiting for your answer" },
  ACCEPTED: { kind: "verified", label: "Accepted" },
  DISPUTED: { kind: "disputed", label: "Disputed" },
  RESOLVED: { kind: "verified", label: "Resolved by an Admin" },
};

/** A Booking outcome's state as a status word. */
export function outcomeStatus(state: OutcomeState): { kind: StatusKind; label: string } {
  return OUTCOME_STATUS[state];
}
