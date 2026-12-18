import {
  isLateCancellation,
  type AvailableSlot,
  type BookingDetailDto,
  type GameOption,
  type MatchFormat,
} from "@footconnect/shared";
import { utcToAlgiersComponents } from "./algiers-time";
import { formatDay } from "./time-words";

export function selectableGameOptions(
  options: readonly GameOption[],
  format: MatchFormat,
): { options: GameOption[]; skipStep: boolean } {
  const filtered = options
    .filter((o) => o.isActive && o.format === format)
    .sort(
      (a, b) =>
        a.durationMinutes - b.durationMinutes ||
        a.price.amountMinor - b.price.amountMinor,
    );
  return { options: filtered, skipStep: filtered.length === 1 };
}

function byDurationThenPrice(a: GameOption, b: GameOption): number {
  return (
    a.durationMinutes - b.durationMinutes ||
    a.price.amountMinor - b.price.amountMinor
  );
}

/**
 * The Pitch's active Game Options in the challenge's Format, split into those that fit the agreed
 * window and those that are too long. The step is skipped when exactly one option fits.
 */
export function gameOptionsForWindow(
  options: readonly GameOption[],
  format: MatchFormat,
  windowMinutes: number,
): {
  fitting: GameOption[];
  tooLong: { option: GameOption; reason: string }[];
  skipStep: boolean;
} {
  const offered = options
    .filter((o) => o.isActive && o.format === format)
    .sort(byDurationThenPrice);
  const fitting = offered.filter((o) => o.durationMinutes <= windowMinutes);
  const tooLong = offered
    .filter((o) => o.durationMinutes > windowMinutes)
    .map((option) => ({
      option,
      reason: `Longer than your ${windowMinutes}-min window`,
    }));
  return { fitting, tooLong, skipStep: fitting.length === 1 };
}

/**
 * Step 1's Pitch order: Pitches with a fitting Game Option first, in the given order, each with its
 * cheapest fitting price; then those with none, disabled, with the reason.
 */
export function orderPitches<P extends { id: string }>(
  pitches: readonly P[],
  optionsByPitch: ReadonlyMap<string, readonly GameOption[]>,
  format: MatchFormat,
  windowMinutes: number,
): { pitch: P; fromPriceMinor?: number; disabledReason?: string }[] {
  const rows = pitches.map((pitch) => {
    const { fitting } = gameOptionsForWindow(
      optionsByPitch.get(pitch.id) ?? [],
      format,
      windowMinutes,
    );
    if (fitting.length === 0) {
      return {
        pitch,
        disabledReason: `No Game Option fits your ${windowMinutes}-min window`,
      };
    }
    return {
      pitch,
      fromPriceMinor: Math.min(...fitting.map((o) => o.price.amountMinor)),
    };
  });
  return [
    ...rows.filter((r) => !r.disabledReason),
    ...rows.filter((r) => r.disabledReason),
  ];
}

export interface SlotDayGroup {
  /** Algiers calendar day, YYYY-MM-DD. */
  dateStr: string;
  label: string;
  slots: AvailableSlot[];
}

/** Slots fully inside the challenge window, grouped by Algiers day in chronological order. */
export function groupSlotsByAlgiersDay(
  slots: readonly AvailableSlot[],
  window: { startAt: string; endAt: string },
  now: Date = new Date(),
): SlotDayGroup[] {
  const from = new Date(window.startAt).getTime();
  const to = new Date(window.endAt).getTime();
  const sorted = slots
    .filter(
      (s) =>
        new Date(s.startAt).getTime() >= from &&
        new Date(s.endAt).getTime() <= to,
    )
    .sort(
      (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
    );

  const groups: SlotDayGroup[] = [];
  for (const slot of sorted) {
    const { dateStr } = utcToAlgiersComponents(slot.startAt);
    let group = groups[groups.length - 1];
    if (!group || group.dateStr !== dateStr) {
      group = {
        dateStr,
        label: formatDay(slot.startAt, now),
        slots: [],
      };
      groups.push(group);
    }
    group.slots.push(slot);
  }
  return groups;
}

export type BookingRecovery =
  | "refresh-slots"
  | "reload-pitch"
  | "back-to-pitches"
  | "back-to-challenge"
  | "retry";

export interface BookingRecoveryState {
  recovery: BookingRecovery;
  message: string;
}

const PITCH_MISMATCH =
  "This pitch no longer fits your challenge. Choose another pitch.";

/** Maps a Booking creation failure (an ApiError with a `{ code, message }` body) to what the flow does next. */
export function recoverFromBookingError(err: unknown): BookingRecoveryState {
  const body = (err as { body?: { code?: unknown; message?: unknown } } | null)
    ?.body;
  const code = typeof body?.code === "string" ? body.code : "";
  const text = (
    typeof body?.message === "string" ? body.message : ""
  ).toLowerCase();

  if (code === "INVENTORY_CONFLICT") {
    return {
      recovery: "refresh-slots",
      message: "That Slot was just taken. Pick another time.",
    };
  }
  if (text.includes("game option")) {
    if (text.includes("not found") || text.includes("no longer active")) {
      return {
        recovery: "reload-pitch",
        message: "That Game Option is no longer offered. Choose another.",
      };
    }
    if (text.includes("does not match")) {
      return { recovery: "back-to-pitches", message: PITCH_MISMATCH };
    }
  }
  if (code === "CONDITIONS_VIOLATION" && /pitch|window|radius/.test(text)) {
    return { recovery: "back-to-pitches", message: PITCH_MISMATCH };
  }
  if (code === "STATE_CONFLICT") {
    if (text.includes("booking deadline")) {
      return {
        recovery: "back-to-challenge",
        message: "The booking deadline has passed.",
      };
    }
    if (
      text.includes("accepted status") ||
      text.includes("active booking request")
    ) {
      return {
        recovery: "back-to-challenge",
        message: "This challenge can no longer be booked. Check its status.",
      };
    }
  }
  return {
    recovery: "retry",
    message:
      "Could not send the Booking request. Check your connection and try again.",
  };
}

// ---------------------------------------------------------------------------
// Booking status presentation (challenge screen)
// ---------------------------------------------------------------------------

export type BookingViewer = "organizer" | "opposing-captain" | "member";

export type BookingAreaStatus =
  | "book"
  | "waiting-for-owner"
  | "confirmed"
  | "declined"
  | "expired"
  | "cancelled-by-owner"
  | "cancelled-by-team"
  | "deadline-passed";

export interface BookingAreaView {
  status: BookingAreaStatus;
  /** Only for waiting-for-owner: ms until the owner's response deadline (never negative). */
  timeLeftMs?: number;
  /** Decline reason or cancellation reason, when the server gave one. */
  reason?: string;
  actions: {
    book: boolean;
    bookAgain: boolean;
    cancel: boolean;
    /** Cancelling now would count as late for the team's reliability. */
    lateCancellationWarning: boolean;
  };
  /** Booking details to show; absent when there is no Booking. */
  details?: {
    pitchName?: string;
    address?: string;
    format?: MatchFormat | null;
    durationMinutes?: number | null;
    startAt: string;
    endAt: string;
    priceAmountMinor: number;
    currency: BookingDetailDto["currency"];
    paymentStatus: BookingDetailDto["paymentStatus"];
  };
}

const TERMINAL_STATUS: Partial<
  Record<BookingDetailDto["status"], BookingAreaStatus>
> = {
  DECLINED: "declined",
  EXPIRED: "expired",
  CANCELLED_BY_OWNER: "cancelled-by-owner",
  CANCELLED_BY_TEAM: "cancelled-by-team",
};

/** Booking state × viewer × booking deadline × now → what the challenge's Booking area shows. */
export function presentBookingArea(input: {
  booking: BookingDetailDto | null | undefined;
  viewer: BookingViewer;
  bookingDeadline: string | null | undefined;
  now: Date;
}): BookingAreaView {
  const { booking, viewer, bookingDeadline, now } = input;
  const isOrganizer = viewer === "organizer";
  const deadlinePassed =
    !!bookingDeadline && new Date(bookingDeadline).getTime() <= now.getTime();
  const actions = {
    book: false,
    bookAgain: false,
    cancel: false,
    lateCancellationWarning: false,
  };

  if (!booking) {
    actions.book = isOrganizer && !deadlinePassed;
    return { status: deadlinePassed ? "deadline-passed" : "book", actions };
  }

  const details: BookingAreaView["details"] = {
    pitchName: booking.pitch?.name,
    address: booking.pitch?.address,
    format: booking.format,
    durationMinutes: booking.durationMinutes,
    startAt: booking.startAt,
    endAt: booking.endAt,
    priceAmountMinor: booking.priceAmountMinor,
    currency: booking.currency,
    paymentStatus: booking.paymentStatus,
  };

  if (
    booking.status === "PENDING_OWNER_CONFIRMATION" ||
    booking.status === "CONFIRMED"
  ) {
    actions.cancel = isOrganizer;
    actions.lateCancellationWarning =
      isOrganizer && isLateCancellation(booking.startAt, now);
    if (booking.status === "CONFIRMED")
      return { status: "confirmed", actions, details };
    return {
      status: "waiting-for-owner",
      timeLeftMs: Math.max(
        0,
        new Date(booking.ownerResponseDeadline).getTime() - now.getTime(),
      ),
      actions,
      details,
    };
  }

  const status = TERMINAL_STATUS[booking.status] ?? "expired";
  const canRetry = isOrganizer && !deadlinePassed;
  actions.bookAgain = canRetry && status !== "cancelled-by-team";
  actions.book = canRetry && status === "cancelled-by-team";
  return {
    status,
    reason: booking.cancellationReason ?? undefined,
    actions,
    details,
  };
}

export const BOOKING_AREA_LABEL: Record<BookingAreaStatus, string> = {
  book: "Book a pitch",
  "waiting-for-owner": "Waiting for owner",
  confirmed: "Confirmed",
  declined: "Declined",
  expired: "Expired",
  "cancelled-by-owner": "Cancelled by owner",
  "cancelled-by-team": "Cancelled by team",
  "deadline-passed": "Deadline passed",
};

export const PAYMENT_LABEL: Record<BookingDetailDto["paymentStatus"], string> =
  {
    UNPAID: "Payment at the venue",
    PAID_AT_VENUE: "Paid at the venue",
    WAIVED: "Payment waived",
  };

export const FORMAT_LABEL: Record<MatchFormat, string> = {
  FIVE_A_SIDE: "5v5",
  SEVEN_A_SIDE: "7v7",
  ELEVEN_A_SIDE: "11v11",
};

export function formatTimeLeft(ms: number): string {
  const mins = Math.floor(ms / 60_000);
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
}

const FLOW_ROUTES = new Set([
  "ChoosePitch",
  "ChooseGameOption",
  "ChooseSlot",
  "BookingReview",
]);

/**
 * The stack after a Booking request is sent: the flow's routes leave the end of the stack, and it
 * ends on the challenge's page, whether the flow opened from there or from Home.
 */
export function bookingSentRoutes<R extends { name: string; params?: object }>(
  routes: readonly R[],
  challengeId: string,
): (R | { name: "ChallengeDetail"; params: { challengeId: string } })[] {
  let end = routes.length;
  while (end > 0 && FLOW_ROUTES.has(routes[end - 1]!.name)) end--;
  const kept = routes.slice(0, end);
  const last = kept[kept.length - 1];
  const onChallenge =
    last?.name === "ChallengeDetail" &&
    (last.params as { challengeId?: string } | undefined)?.challengeId ===
      challengeId;
  return onChallenge
    ? kept
    : [...kept, { name: "ChallengeDetail", params: { challengeId } }];
}
