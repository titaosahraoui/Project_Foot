import type {
  AvailableSlot,
  BlockingRange,
  Money,
  PitchAvailabilityRule,
  PitchBlock,
} from "@footconnect/shared";
import { HttpError } from "../../middleware/error-handler";

const MINUTE_MS = 60 * 1000;
const ONE_DAY_MS = 24 * 60 * MINUTE_MS;
const ALGIERS_OFFSET_MS = 60 * MINUTE_MS; // UTC+1
const MAX_QUERY_RANGE_MS = 31 * 24 * 60 * 60 * 1000;

export interface ComputeAvailableSlotsParams {
  fixedPrice: Money;
  rules: PitchAvailabilityRule[];
  blocks: PitchBlock[];
  from: Date;
  to: Date;
  durationMinutes: number;
  extraBlocks?: BlockingRange[];
  blockingBookings?: BlockingRange[];
  bufferMinutes?: number;
  leadTimeMinutes?: number;
  now?: Date;
}

/**
 * Given a UTC Date, returns the Algiers local year, month, date, and day of week.
 */
export function getAlgiersLocalDate(utcDate: Date): {
  year: number;
  month: number;
  date: number;
  dayOfWeek: number;
} {
  const localMs = utcDate.getTime() + ALGIERS_OFFSET_MS;
  const d = new Date(localMs);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    date: d.getUTCDate(),
    dayOfWeek: d.getUTCDay(),
  };
}

/**
 * Given an Algiers calendar date (year, month, date), returns the UTC timestamp
 * corresponding to midnight (00:00) in Algiers.
 */
export function getAlgiersMidnightUTC(year: number, month: number, date: number): number {
  return Date.UTC(year, month, date, 0, 0, 0) - ALGIERS_OFFSET_MS;
}

/** Midnight in Algiers on the day `date` falls in. */
export function startOfAlgiersDay(date: Date): Date {
  const local = getAlgiersLocalDate(date);
  return new Date(getAlgiersMidnightUTC(local.year, local.month, local.date));
}

/**
 * When the Pitch is open on the days from..to touches: its Operating Hours as real times, in order.
 * Windows that touch are one, also across midnight.
 */
export function getOpenRanges(
  rules: Pick<PitchAvailabilityRule, "dayOfWeek" | "startMinute" | "endMinute" | "isActive">[],
  from: Date,
  to: Date,
): BlockingRange[] {
  const windows: BlockingRange[] = [];
  for (let day = startOfAlgiersDay(from).getTime(); day < to.getTime(); day += ONE_DAY_MS) {
    const { dayOfWeek } = getAlgiersLocalDate(new Date(day));
    for (const rule of rules) {
      if (!rule.isActive || rule.dayOfWeek !== dayOfWeek) continue;
      windows.push({
        startAt: new Date(day + rule.startMinute * MINUTE_MS),
        endAt: new Date(day + rule.endMinute * MINUTE_MS),
      });
    }
  }
  windows.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  const open: BlockingRange[] = [];
  for (const window of windows) {
    const last = open.at(-1);
    if (last && window.startAt <= last.endAt) {
      if (window.endAt > last.endAt) last.endAt = window.endAt;
    } else {
      open.push(window);
    }
  }
  return open;
}

/**
 * Computes exact UTC available slots for a pitch within [from, to] for durationMinutes.
 * Slots start on the half-hour (:00 or :30) in Algiers local time, fit inside Operating Hours,
 * start no sooner than the pitch's Lead Time from the injected `now`, and overlap no Closure
 * and no Blocking Booking plus its Buffer.
 *
 * Buffer applies only AFTER Blocking Bookings, never before, and never to Closures.
 */
export function computeAvailableSlots({
  fixedPrice,
  rules,
  blocks,
  from,
  to,
  durationMinutes,
  extraBlocks = [],
  blockingBookings = [],
  bufferMinutes = 0,
  leadTimeMinutes = 120,
  now,
}: ComputeAvailableSlotsParams): AvailableSlot[] {
  if (isNaN(from.getTime()) || isNaN(to.getTime())) {
    throw new HttpError(400, "Invalid from or to timestamp");
  }
  if (to.getTime() <= from.getTime()) {
    throw new HttpError(400, "to timestamp must be after from timestamp");
  }
  if (to.getTime() - from.getTime() > MAX_QUERY_RANGE_MS) {
    throw new HttpError(400, "Query range cannot exceed 31 days");
  }
  if (durationMinutes < 30 || durationMinutes > 180) {
    throw new HttpError(400, "durationMinutes must be between 30 and 180");
  }

  const activeRules = rules.filter((r) => r.isActive);
  if (activeRules.length === 0) {
    return [];
  }

  // Active Closures (PitchBlock): cancelledAt must be null/undefined.
  // Closures and extraBlocks have NO buffer; touching ends are allowed.
  const activeClosures: BlockingRange[] = [
    ...blocks
      .filter((b) => !b.cancelledAt)
      .map((b) => ({
        startAt: new Date(b.startAt),
        endAt: new Date(b.endAt),
      })),
    ...extraBlocks.map((b) => ({
      startAt: new Date(b.startAt),
      endAt: new Date(b.endAt),
    })),
  ];

  // Blocking Bookings: Buffer applies ONLY after Blocking Bookings.
  const bufferMs = Math.max(0, bufferMinutes) * 60 * 1000;
  const bookingsWithBuffer = blockingBookings.map((b) => ({
    startAt: new Date(b.startAt),
    endAtWithBuffer: new Date(new Date(b.endAt).getTime() + bufferMs),
  }));

  const slotPrice = fixedPrice;

  // Lead Time cutoff: slots cannot start earlier than now + Lead Time
  const leadTimeMs = leadTimeMinutes * 60 * 1000;
  const leadTimeCutoffMs = now !== undefined ? now.getTime() + leadTimeMs : undefined;

  const slots: AvailableSlot[] = [];

  // Determine starting and ending Algiers local calendar days
  const fromLocal = getAlgiersLocalDate(from);
  const toLocal = getAlgiersLocalDate(to);

  // We iterate day by day in Algiers local time
  let currentMidnightUTC = getAlgiersMidnightUTC(
    fromLocal.year,
    fromLocal.month,
    fromLocal.date,
  );
  const endMidnightUTC = getAlgiersMidnightUTC(toLocal.year, toLocal.month, toLocal.date);

  while (currentMidnightUTC <= endMidnightUTC) {
    const local = getAlgiersLocalDate(new Date(currentMidnightUTC + ALGIERS_OFFSET_MS));
    const dayOfWeek = local.dayOfWeek;

    const dayRules = activeRules.filter((r) => r.dayOfWeek === dayOfWeek);

    for (const rule of dayRules) {
      // Slots always start on the half-hour grid in Algiers time (:00 or :30)
      const firstSlotMinute = Math.ceil(rule.startMinute / 30) * 30;

      for (
        let slotStartMinute = firstSlotMinute;
        slotStartMinute + durationMinutes <= rule.endMinute;
        slotStartMinute += 30
      ) {
        const slotStartMs = currentMidnightUTC + slotStartMinute * 60 * 1000;
        const slotEndMs = slotStartMs + durationMinutes * 60 * 1000;

        const slotStart = new Date(slotStartMs);
        const slotEnd = new Date(slotEndMs);

        // Check if slot falls within [from, to]
        if (slotStart.getTime() < from.getTime() || slotEnd.getTime() > to.getTime()) {
          continue;
        }

        // Check Lead Time boundary (if now is provided)
        if (leadTimeCutoffMs !== undefined && slotStart.getTime() < leadTimeCutoffMs) {
          continue;
        }

        // Check for overlap with any Closure (touching ends are allowed: start < end && end > start)
        const isBlockedByClosure = activeClosures.some(
          (closure) =>
            closure.startAt.getTime() < slotEnd.getTime() &&
            closure.endAt.getTime() > slotStart.getTime(),
        );
        if (isBlockedByClosure) {
          continue;
        }

        // Check for overlap with any Blocking Booking + Buffer
        // Buffer applied after but not before: [startAt, endAtWithBuffer)
        const isBlockedByBooking = bookingsWithBuffer.some(
          (booking) =>
            booking.startAt.getTime() < slotEnd.getTime() &&
            booking.endAtWithBuffer.getTime() > slotStart.getTime(),
        );
        if (isBlockedByBooking) {
          continue;
        }

        slots.push({
          startAt: slotStart.toISOString(),
          endAt: slotEnd.toISOString(),
          price: slotPrice,
        });
      }
    }

    currentMidnightUTC += ONE_DAY_MS;
  }

  // Deduplicate slots that share the same startAt and endAt (e.g. from overlapping availability rules)
  const uniqueSlots: AvailableSlot[] = [];
  const seenSlotKeys = new Set<string>();
  for (const slot of slots) {
    const key = `${slot.startAt}__${slot.endAt}`;
    if (!seenSlotKeys.has(key)) {
      seenSlotKeys.add(key);
      uniqueSlots.push(slot);
    }
  }

  // Preserve chronological ordering
  uniqueSlots.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  return uniqueSlots;
}
