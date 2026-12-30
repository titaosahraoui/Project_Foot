import type {
  BlockingRange as TimeRange,
  BookingStatus,
  DirectBookingStatus,
  Insights,
  InsightsBooking,
  InsightsHour,
  OfflinePaymentStatus,
} from "@footconnect/shared";

/**
 * Every number of Insights (spec #315), worked out from the Bookings each time. Nothing is stored,
 * so a late payment or a correction shows at once.
 */

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
/** Algiers is UTC+1 all year. */
const ALGIERS_OFFSET_MS = HOUR_MS;

const COUNTED: ReadonlySet<BookingStatus | DirectBookingStatus> = new Set<InsightsBooking["status"]>([
  "CONFIRMED",
  "BOOKED",
  "DID_NOT_COME",
]);

/** The one rule for what counts: for money, how many, occupancy and the export. */
export function countsInInsights<T extends { status: BookingStatus | DirectBookingStatus }>(
  booking: T,
): booking is T & { status: InsightsBooking["status"] } {
  return COUNTED.has(booking.status);
}

export interface CountedBooking extends TimeRange {
  source: InsightsBooking["source"];
  priceAmountMinor: number;
  paymentStatus: OfflinePaymentStatus;
}

export interface RequestedBooking {
  status: BookingStatus;
  priceAmountMinor: number;
  createdAt: Date;
  confirmedAt: Date | null;
  declinedAt: Date | null;
}

const sum = (numbers: number[]) => numbers.reduce((total, n) => total + n, 0);
const priceOf = (bookings: { priceAmountMinor: number }[]) => sum(bookings.map((b) => b.priceAmountMinor));

/** Owed: not paid, and over. The rule for the Unpaid number and for its list. */
export function isUnpaid({ paymentStatus, endAt }: Pick<CountedBooking, "paymentStatus" | "endAt">, now: Date): boolean {
  return paymentStatus === "UNPAID" && endAt <= now;
}

export function moneyOf(bookings: CountedBooking[], now: Date): Insights["money"] {
  const withPayment = (status: OfflinePaymentStatus) => bookings.filter((b) => b.paymentStatus === status);
  const owed = withPayment("UNPAID");
  const unpaid = owed.filter((b) => isUnpaid(b, now));
  return {
    takenAmountMinor: priceOf(withPayment("PAID_AT_VENUE")),
    unpaidAmountMinor: priceOf(unpaid),
    unpaidCount: unpaid.length,
    waivedAmountMinor: priceOf(withPayment("WAIVED")),
    stillToComeAmountMinor: priceOf(owed) - priceOf(unpaid),
  };
}

export function bookingCountsOf(bookings: Pick<CountedBooking, "source">[]): Insights["bookings"] {
  const direct = bookings.filter((b) => b.source === "DIRECT").length;
  return { total: bookings.length, footConnect: bookings.length - direct, direct };
}

function median(numbers: number[]): number | null {
  if (numbers.length === 0) return null;
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return (sorted[Math.ceil(middle) - 1]! + sorted[Math.floor(middle)]!) / 2;
}

/** What became of each request. One that was confirmed stays confirmed, also when cancelled later. */
export function requestsOf(requests: RequestedBooking[]): Insights["requests"] {
  const expired = requests.filter((r) => r.status === "EXPIRED");
  const answerTimes = requests.flatMap((r) => {
    const answeredAt = r.confirmedAt ?? r.declinedAt;
    return answeredAt ? [answeredAt.getTime() - r.createdAt.getTime()] : [];
  });
  const medianAnswer = median(answerTimes);
  return {
    received: requests.length,
    confirmed: requests.filter((r) => r.confirmedAt || r.status === "CONFIRMED").length,
    declined: requests.filter((r) => r.status === "DECLINED").length,
    expired: expired.length,
    expiredAmountMinor: priceOf(expired),
    cancelledBeforeAnswer: requests.filter((r) => r.status === "CANCELLED_BY_TEAM" && !r.confirmedAt).length,
    medianAnswerMinutes: medianAnswer === null ? null : Math.max(0, Math.round(medianAnswer / MINUTE_MS)),
  };
}

// ---- Occupancy ------------------------------------------------------------------------------------

/** Sorted, with those that touch or overlap made one, so a time booked twice counts once. */
function merge(ranges: TimeRange[]): TimeRange[] {
  const merged: TimeRange[] = [];
  for (const range of [...ranges].sort((a, b) => a.startAt.getTime() - b.startAt.getTime())) {
    const last = merged.at(-1);
    if (last && range.startAt <= last.endAt) {
      if (range.endAt > last.endAt) last.endAt = range.endAt;
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

/** The time in both. */
function overlap(a: TimeRange[], b: TimeRange[]): TimeRange[] {
  return a.flatMap((x) =>
    b
      .filter((y) => y.startAt < x.endAt && y.endAt > x.startAt)
      .map((y) => ({
        startAt: y.startAt > x.startAt ? y.startAt : x.startAt,
        endAt: y.endAt < x.endAt ? y.endAt : x.endAt,
      })),
  );
}

/** The time in `ranges` that none of `taken` covers. */
function without(ranges: TimeRange[], taken: TimeRange[]): TimeRange[] {
  const merged = merge(taken);
  return ranges.flatMap((range) => {
    const left: TimeRange[] = [];
    let { startAt } = range;
    for (const t of merged) {
      if (t.endAt <= startAt || t.startAt >= range.endAt) continue;
      if (t.startAt > startAt) left.push({ startAt, endAt: t.startAt });
      startAt = t.endAt;
    }
    if (startAt < range.endAt) left.push({ startAt, endAt: range.endAt });
    return left;
  });
}

export interface PitchTime {
  /** Its Operating Hours as real times. */
  open: TimeRange[];
  closures: TimeRange[];
  /** The Bookings that count. */
  booked: TimeRange[];
}

/**
 * Booked time over open time, in all and for each hour of the week. Only what has passed counts.
 * Here a Booking across midnight gives each day its own part, because each day has its own open time.
 */
export function occupancyOf(
  pitches: PitchTime[],
  period: { from: Date; to: Date },
  now: Date,
): Insights["occupancy"] & { hours: InsightsHour[] } {
  /** By hour of the week, from Sunday 00:00. */
  const cells = new Map<number, { booked: number; open: number }>();
  const add = (ranges: TimeRange[], kind: "booked" | "open", passed = true) => {
    for (const range of ranges) {
      for (let start = range.startAt.getTime(); start < range.endAt.getTime(); ) {
        const end = Math.min(start - (start % HOUR_MS) + HOUR_MS, range.endAt.getTime());
        const local = new Date(start + ALGIERS_OFFSET_MS);
        const key = local.getUTCDay() * 24 + local.getUTCHours();
        const cell = cells.get(key) ?? { booked: 0, open: 0 };
        if (passed) cell[kind] += end - start;
        cells.set(key, cell);
        start = end;
      }
    }
  };

  const whole = [{ startAt: period.from, endAt: period.to }];
  const passed = [{ startAt: period.from, endAt: now < period.to ? now : period.to }];
  for (const pitch of pitches) {
    const hours = without(merge(pitch.open), pitch.closures);
    add(overlap(hours, whole), "open", false); // A cell for every open hour, also those to come.
    const open = overlap(hours, passed);
    add(open, "open");
    add(overlap(open, merge(pitch.booked)), "booked");
  }

  const toOccupancy = ({ booked, open }: { booked: number; open: number }) => ({
    percent: open > 0 ? Math.round((booked / open) * 100) : null,
    bookedMinutes: Math.round(booked / MINUTE_MS),
    openMinutes: Math.round(open / MINUTE_MS),
  });
  const all = [...cells.values()];
  return {
    ...toOccupancy({ booked: sum(all.map((c) => c.booked)), open: sum(all.map((c) => c.open)) }),
    hours: [...cells]
      .sort(([a], [b]) => a - b)
      .map(([key, cell]) => ({ dayOfWeek: Math.floor(key / 24), hour: key % 24, ...toOccupancy(cell) })),
  };
}

// ---- Compared with before -------------------------------------------------------------------------

interface ComparedNumbers {
  taken: number;
  bookings: number;
  /** Occupancy. */
  percent: number | null;
}

/** Null when the period before had no Bookings. */
export function changeBetween(
  current: ComparedNumbers,
  before: ComparedNumbers,
): Omit<NonNullable<Insights["comparison"]>, "startDay" | "endDay"> | null {
  if (before.bookings === 0) return null;
  const percent = (now: number, then: number) => (then === 0 ? null : Math.round(((now - then) / then) * 100));
  return {
    takenPercent: percent(current.taken, before.taken),
    bookingsPercent: percent(current.bookings, before.bookings),
    occupancyPoints:
      current.percent === null || before.percent === null ? null : current.percent - before.percent,
  };
}
