import type { BookingDetailDto } from "@footconnect/shared";

/** What Today's numbers need from one of the day's Bookings. */
export type TodayBooking = Pick<BookingDetailDto, "id" | "status" | "startAt" | "priceAmountMinor" | "paymentStatus" | "pitch">;

/** Today's four numbers (docs/design/desktop-revamp-2026-12.md, "Today", Definitions). */
export interface TodaySummary {
  /** Blocking Bookings: confirmed or waiting for the owner's answer. */
  bookings: number;
  confirmed: number;
  waiting: number;
  /** The earliest confirmed Booking that starts after now. */
  nextKickoff: { startAt: string; pitchName: string } | null;
  /** Every confirmed price that isn't waived. */
  expectedMinor: number;
  /** Confirmed prices marked paid at the venue. */
  paidMinor: number;
}

/** Summarises the Bookings that start today in Algiers; the caller picks the day. */
export function summarizeToday(bookings: readonly TodayBooking[], now: Date): TodaySummary {
  const confirmed = bookings.filter((b) => b.status === "CONFIRMED");
  const waiting = bookings.filter((b) => b.status === "PENDING_OWNER_CONFIRMATION");

  const next = confirmed
    .filter((b) => new Date(b.startAt).getTime() > now.getTime())
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())[0];

  return {
    bookings: confirmed.length + waiting.length,
    confirmed: confirmed.length,
    waiting: waiting.length,
    nextKickoff: next ? { startAt: next.startAt, pitchName: next.pitch?.name ?? "a Pitch" } : null,
    expectedMinor: confirmed.filter((b) => b.paymentStatus !== "WAIVED").reduce((sum, b) => sum + b.priceAmountMinor, 0),
    paidMinor: confirmed.filter((b) => b.paymentStatus === "PAID_AT_VENUE").reduce((sum, b) => sum + b.priceAmountMinor, 0),
  };
}
