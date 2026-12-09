import type { BookingTeamOutcomeType } from "@footconnect/shared";

export interface ResponseCountdown {
  label: string;
  /** `urgent` under 3 hours, so the badge can draw the eye. */
  tone: "expired" | "urgent" | "normal";
  isExpired: boolean;
}

/** How long the Pitch Owner has left to answer a Booking request. */
export function responseCountdown(deadlineIso: string, now: Date = new Date()): ResponseCountdown {
  const diffMs = new Date(deadlineIso).getTime() - now.getTime();
  if (diffMs <= 0) return { label: "Deadline Expired", tone: "expired", isExpired: true };

  const totalMinutes = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const label =
    hours < 2
      ? `${hours > 0 ? `${hours}h ` : ""}${minutes}m left to respond`
      : `${hours}h left to respond`;
  return { label, tone: hours < 3 ? "urgent" : "normal", isExpired: false };
}

/** The outcomes an owner can report for a Team. A late cancellation is within six hours (docs/design.md). */
export const OUTCOME_OPTIONS: readonly { value: BookingTeamOutcomeType; label: string }[] = [
  { value: "COMPLETED", label: "COMPLETED (Attended & played)" },
  { value: "NO_SHOW", label: "NO_SHOW (Did not attend without notice)" },
  { value: "LATE_CANCELLATION", label: "LATE_CANCELLATION (Cancelled within 6h)" },
  { value: "EXCLUDED_OWNER_CANCELLATION", label: "EXCLUDED_OWNER_CANCELLATION (Owner cancelled)" },
];

/** The Requests queue order: the most urgent deadline first. Returns a new array. */
export function sortByResponseDeadline<T extends { ownerResponseDeadline: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => new Date(a.ownerResponseDeadline).getTime() - new Date(b.ownerResponseDeadline).getTime());
}
