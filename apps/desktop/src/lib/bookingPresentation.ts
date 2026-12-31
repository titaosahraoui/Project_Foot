import {
  BOOKING_MESSAGE_MAX_LENGTH,
  BOOKING_OUTCOME_REPORT_WINDOW_HOURS,
  type BookingDetailDto,
  type BookingDto,
  type BookingStatus,
  type BookingTeamOutcomeType,
  type OfflinePaymentStatus,
} from "@footconnect/shared";
import { ALGIERS_TIMEZONE, formatAlgiersLongDate, formatAlgiersTime } from "./formatTime";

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

/** The Requests queue order: the most urgent deadline first. Returns a new array. */
export function sortByResponseDeadline<T extends { ownerResponseDeadline: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => new Date(a.ownerResponseDeadline).getTime() - new Date(b.ownerResponseDeadline).getTime());
}

/** How a Booking's state is drawn: the colour family of its badge and board block. `direct` and `tournament` are for what isn't a Booking from the app. */
export type BookingTone = "direct" | "tournament" | "waiting" | "confirmed" | "playing" | "played" | "closed";

const CLOSED_LABELS: Record<Exclude<BookingStatus, "PENDING_OWNER_CONFIRMATION" | "CONFIRMED">, string> = {
  DECLINED: "Declined",
  CANCELLED_BY_TEAM: "Cancelled by a Team",
  CANCELLED_BY_OWNER: "Cancelled by you",
  EXPIRED: "Expired",
};

/**
 * A Booking's state in the owner's words. A confirmed Booking reads as playing, then played, by the clock;
 * a request past its response deadline reads as expired before the API's sweep marks it so.
 */
export function bookingStatus(
  b: Pick<BookingDto, "status" | "startAt" | "endAt"> & { ownerResponseDeadline?: string },
  now: Date,
): { label: string; tone: BookingTone } {
  if (b.status === "PENDING_OWNER_CONFIRMATION") {
    const lapsed = !!b.ownerResponseDeadline && now.getTime() >= new Date(b.ownerResponseDeadline).getTime();
    return lapsed ? { label: CLOSED_LABELS.EXPIRED, tone: "closed" } : { label: "Waiting for your answer", tone: "waiting" };
  }
  if (b.status === "CONFIRMED") {
    const t = now.getTime();
    if (t >= new Date(b.endAt).getTime()) return { label: "Played", tone: "played" };
    if (t >= new Date(b.startAt).getTime()) return { label: "Playing now", tone: "playing" };
    return { label: "Confirmed", tone: "confirmed" };
  }
  return { label: CLOSED_LABELS[b.status], tone: "closed" };
}

/** "Atlas Hydra FC v Kouba Stars". */
export function bookingTitle(b: { challengerTeam?: { name: string } | null; opponentTeam?: { name: string } | null }): string {
  return `${b.challengerTeam?.name ?? "Challenger Team"} v ${b.opponentTeam?.name ?? "Opponent Team"}`;
}

export const PAYMENT_LABELS: Record<OfflinePaymentStatus, string> = {
  UNPAID: "Not paid yet",
  PAID_AT_VENUE: "Paid",
  WAIVED: "Waived",
};

export const OUTCOME_LABELS: Record<BookingTeamOutcomeType, string> = {
  COMPLETED: "Played",
  NO_SHOW: "No-show",
  LATE_CANCELLATION: "Cancelled late",
  EXCLUDED_OWNER_CANCELLATION: "Not counted",
};

/** What the owner can do with a Booking right now. The API still refuses what it must. */
export interface BookingActions {
  confirm: boolean;
  decline: boolean;
  cancel: boolean;
  markPayment: boolean;
  reportOutcome: boolean;
  /** A request whose response deadline has passed. */
  expired: boolean;
}

export function bookingActions(
  b: Pick<BookingDetailDto, "status" | "endAt" | "ownerResponseDeadline" | "viewerPermissions" | "outcomeReport">,
  now: Date,
): BookingActions {
  const can = b.viewerPermissions;
  const t = now.getTime();
  const pending = b.status === "PENDING_OWNER_CONFIRMATION";
  const expired = pending && t >= new Date(b.ownerResponseDeadline).getTime();
  const confirmed = b.status === "CONFIRMED";
  return {
    confirm: pending && !expired && !!can?.canConfirm,
    decline: pending && !expired && !!can?.canDecline,
    cancel: confirmed && !!can?.canCancel,
    markPayment: confirmed && !!can?.canMarkPayment,
    // The API takes a report from the scheduled end until its window closes; canReportOutcome checks neither.
    reportOutcome:
      !!can?.canReportOutcome &&
      t >= new Date(b.endAt).getTime() &&
      t <= new Date(b.endAt).getTime() + BOOKING_OUTCOME_REPORT_WINDOW_HOURS * 3_600_000 &&
      !b.outcomeReport,
    expired,
  };
}

const algiersDayKey = new Intl.DateTimeFormat("en-CA", { timeZone: ALGIERS_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" });

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

/** The response deadline in a sentence: the time, and how long is left when it is today in Algiers. */
export function answerBy(deadlineIso: string, now: Date): string {
  const deadline = new Date(deadlineIso);
  const time = formatAlgiersTime(deadline);
  const diffMs = deadline.getTime() - now.getTime();
  if (diffMs <= 0) return `This request expired at ${time}.`;
  if (algiersDayKey.format(deadline) !== algiersDayKey.format(now)) {
    return `Answer by ${formatAlgiersLongDate(deadline)}, ${time}.`;
  }
  const totalMinutes = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (totalMinutes === 0) return `Answer by ${time}, in less than a minute.`;
  const left = hours === 0 ? plural(minutes, "minute") : minutes === 0 ? plural(hours, "hour") : `${plural(hours, "hour")} ${plural(minutes, "minute")}`;
  return `Answer by ${time}, in ${left}.`;
}

/** Which outcome report the API accepts for a Booking, and the outcomes it fixes by itself. */
export type OutcomePlan =
  | { kind: "choose"; choices: readonly { value: "COMPLETED" | "NO_SHOW"; label: "Played" | "No-show" }[] }
  | { kind: "owner-cancelled"; outcomes: readonly { teamId: string; type: "EXCLUDED_OWNER_CANCELLATION" }[] }
  | { kind: "late-team-cancellation"; responsibleTeamId: string; outcomes: readonly { teamId: string; type: BookingTeamOutcomeType }[] }
  | { kind: "none" };

export function outcomePlan(
  b: Pick<BookingDto, "status" | "isLateCancellation" | "responsibleTeamId" | "challengerTeamId" | "opponentTeamId">,
): OutcomePlan {
  const teams = [b.challengerTeamId, b.opponentTeamId];
  if (b.status === "CONFIRMED") {
    return { kind: "choose", choices: [{ value: "COMPLETED", label: "Played" }, { value: "NO_SHOW", label: "No-show" }] };
  }
  if (b.status === "CANCELLED_BY_OWNER") {
    return { kind: "owner-cancelled", outcomes: teams.map((teamId) => ({ teamId, type: "EXCLUDED_OWNER_CANCELLATION" as const })) };
  }
  if (b.status === "CANCELLED_BY_TEAM" && b.isLateCancellation) {
    // Mirrors reportBookingOutcome in the API: with no Team named, the challenger is responsible.
    const responsibleTeamId = b.responsibleTeamId ?? b.challengerTeamId;
    const other = teams.find((id) => id !== responsibleTeamId) ?? b.opponentTeamId;
    return {
      kind: "late-team-cancellation",
      responsibleTeamId,
      outcomes: [
        { teamId: responsibleTeamId, type: "LATE_CANCELLATION" },
        { teamId: other, type: "COMPLETED" },
      ],
    };
  }
  return { kind: "none" };
}

/** What is wrong with a decline or cancellation reason, or null when the API will accept it. */
export function reasonProblem(reason: string, kind: "decline" | "cancel"): string | null {
  if (!reason.trim()) return kind === "decline" ? "Tell the Organizer why you're declining." : "Tell both Captains why you're cancelling.";
  if (reason.length > BOOKING_MESSAGE_MAX_LENGTH) return `Keep the reason to ${BOOKING_MESSAGE_MAX_LENGTH} characters or fewer.`;
  return null;
}

/** A board block's status line: the status, plus what the owner still has to do before kick-off. */
export function boardBlockStatus(
  b: Pick<BookingDto, "status" | "startAt" | "endAt" | "ownerResponseDeadline" | "paymentStatus">,
  now: Date,
): { label: string; tone: BookingTone } {
  const status = bookingStatus(b, now);
  if (status.tone === "waiting") return { label: `Waiting, answer by ${formatAlgiersTime(b.ownerResponseDeadline)}`, tone: "waiting" };
  if (status.tone === "confirmed" && b.paymentStatus === "UNPAID") return { label: "Confirmed, not paid yet", tone: "confirmed" };
  return status;
}
