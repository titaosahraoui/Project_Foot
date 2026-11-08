import type { AvailableSlot, GameOption, MatchFormat } from "@footconnect/shared";
import { formatAlgiersDateTime, utcToAlgiersComponents } from "./algiers-time";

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
): SlotDayGroup[] {
  const from = new Date(window.startAt).getTime();
  const to = new Date(window.endAt).getTime();
  const sorted = slots
    .filter(
      (s) => new Date(s.startAt).getTime() >= from && new Date(s.endAt).getTime() <= to,
    )
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  const groups: SlotDayGroup[] = [];
  for (const slot of sorted) {
    const { dateStr } = utcToAlgiersComponents(slot.startAt);
    let group = groups[groups.length - 1];
    if (!group || group.dateStr !== dateStr) {
      group = {
        dateStr,
        label: formatAlgiersDateTime(slot.startAt).split(" · ")[0] ?? dateStr,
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

const PITCH_MISMATCH = "This pitch no longer fits your challenge. Choose another pitch.";

/** Maps a Booking creation failure (an ApiError with a `{ code, message }` body) to what the flow does next. */
export function recoverFromBookingError(err: unknown): BookingRecoveryState {
  const body = (err as { body?: { code?: unknown; message?: unknown } } | null)?.body;
  const code = typeof body?.code === "string" ? body.code : "";
  const text = (typeof body?.message === "string" ? body.message : "").toLowerCase();

  if (code === "INVENTORY_CONFLICT") {
    return { recovery: "refresh-slots", message: "That Slot was just taken. Pick another time." };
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
      return { recovery: "back-to-challenge", message: "The booking deadline has passed." };
    }
    if (text.includes("accepted status") || text.includes("active booking request")) {
      return {
        recovery: "back-to-challenge",
        message: "This challenge can no longer be booked. Check its status.",
      };
    }
  }
  return {
    recovery: "retry",
    message: "Could not send the Booking request. Check your connection and try again.",
  };
}
