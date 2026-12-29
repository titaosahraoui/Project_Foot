import type { BookingDetailDto, DirectBooking } from "@footconnect/shared";
import { algiersMinuteOfDay } from "./todayBoard";

/** What Today's numbers need from one of the day's Bookings or Direct Bookings. */
export type TodayBooking = Pick<BookingDetailDto, "id" | "startAt" | "priceAmountMinor" | "paymentStatus"> & {
  status: BookingDetailDto["status"] | DirectBooking["status"];
  pitch?: { name: string } | null;
};

/** Today's four numbers (docs/design/desktop-revamp-2026-12.md, "Today", Definitions). */
export interface TodaySummary {
  /** Everything that has time on a Pitch: confirmed, waiting for the owner's answer, or Direct. */
  bookings: number;
  confirmed: number;
  waiting: number;
  /** Direct Bookings that are booked. */
  direct: number;
  /** The earliest confirmed or Direct Booking that starts after now. */
  nextKickoff: { startAt: string; pitchName: string } | null;
  /**
   * Every confirmed or Direct price that isn't waived. A customer who didn't come still owes theirs until
   * the owner waives it, as in Insights.
   */
  expectedMinor: number;
  /** Those marked paid at the venue. */
  paidMinor: number;
}

/**
 * Summarises the Bookings that start on `dateStr` in Algiers. The API returns every Booking that overlaps
 * the day, so one from last night that runs past midnight is left out: it belongs to yesterday's numbers.
 */
export function summarizeToday(bookings: readonly TodayBooking[], dateStr: string, now: Date): TodaySummary {
  const today = bookings.filter((b) => algiersMinuteOfDay(b.startAt, dateStr) >= 0);
  const confirmed = today.filter((b) => b.status === "CONFIRMED");
  const waiting = today.filter((b) => b.status === "PENDING_OWNER_CONFIRMATION");

  const direct = today.filter((b) => b.status === "BOOKED");
  const owed = [...confirmed, ...direct, ...today.filter((b) => b.status === "DID_NOT_COME")];

  const next = [...confirmed, ...direct]
    .filter((b) => new Date(b.startAt).getTime() > now.getTime())
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())[0];

  return {
    bookings: confirmed.length + waiting.length + direct.length,
    confirmed: confirmed.length,
    waiting: waiting.length,
    direct: direct.length,
    nextKickoff: next ? { startAt: next.startAt, pitchName: next.pitch?.name ?? "a Pitch" } : null,
    expectedMinor: owed.filter((b) => b.paymentStatus !== "WAIVED").reduce((sum, b) => sum + b.priceAmountMinor, 0),
    paidMinor: owed.filter((b) => b.paymentStatus === "PAID_AT_VENUE").reduce((sum, b) => sum + b.priceAmountMinor, 0),
  };
}
