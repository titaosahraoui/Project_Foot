import { describe, expect, it } from "vitest";
import type { BookingStatus, OfflinePaymentStatus } from "@footconnect/shared";
import { summarizeToday, type TodayBooking } from "./todaySummary";

// Thursday 10 December 2026, 18:40 in Algiers.
const now = new Date("2026-12-10T17:40:00Z");
const hydra = { name: "Hydra Arena" },
  casbah = { name: "Casbah Indoor Five" },
  elBiar = { name: "El Biar Grass Park" };
const b = (id: string, status: BookingStatus, startAt: string, price: number, paymentStatus: OfflinePaymentStatus, pitch: { name: string }) =>
  ({ id, status, startAt, priceAmountMinor: price * 100, paymentStatus, pitch }) as TodayBooking;
const day = [
  b("b1", "CONFIRMED", "2026-12-10T16:00:00Z", 6000, "PAID_AT_VENUE", hydra),
  b("b2", "CONFIRMED", "2026-12-10T18:00:00Z", 8500, "UNPAID", hydra),
  b("b3", "PENDING_OWNER_CONFIRMATION", "2026-12-10T20:00:00Z", 6000, "UNPAID", hydra),
  b("b4", "CONFIRMED", "2026-12-10T17:00:00Z", 5000, "PAID_AT_VENUE", casbah),
  b("b5", "CONFIRMED", "2026-12-10T20:00:00Z", 5000, "UNPAID", casbah),
  b("b6", "CONFIRMED", "2026-12-10T15:00:00Z", 12000, "PAID_AT_VENUE", elBiar),
  b("b7", "PENDING_OWNER_CONFIRMATION", "2026-12-10T19:30:00Z", 12000, "UNPAID", elBiar),
  b("x1", "DECLINED", "2026-12-10T19:00:00Z", 5000, "UNPAID", casbah),
];

describe("summarizeToday", () => {
  it("counts the day's Blocking Bookings and the money due at the venue", () => {
    expect(summarizeToday(day, "2026-12-10", now)).toEqual({
      bookings: 7,
      confirmed: 5,
      waiting: 2,
      nextKickoff: { startAt: "2026-12-10T18:00:00Z", pitchName: "Hydra Arena" },
      expectedMinor: 3_650_000,
      paidMinor: 2_300_000,
    });
  });

  it("leaves a waived Booking out of the money expected", () => {
    const waived = b("w1", "CONFIRMED", "2026-12-10T21:00:00Z", 4000, "WAIVED", casbah);
    expect(summarizeToday([...day, waived], "2026-12-10", now)).toMatchObject({ confirmed: 6, expectedMinor: 3_650_000 });
  });

  it("has no next kick-off once every confirmed Booking has started", () => {
    expect(summarizeToday(day, "2026-12-10", new Date("2026-12-10T20:30:00Z")).nextKickoff).toBeNull();
  });

  it("names the next kick-off's Pitch even when the Booking carries none", () => {
    const noPitch = { ...b("n1", "CONFIRMED", "2026-12-10T18:10:00Z", 5000, "UNPAID", hydra), pitch: undefined } as TodayBooking;
    expect(summarizeToday([noPitch], "2026-12-10", now).nextKickoff).toEqual({ startAt: "2026-12-10T18:10:00Z", pitchName: "a Pitch" });
  });

  it("is all zeros on a day with no Bookings", () => {
    expect(summarizeToday([], "2026-12-10", now)).toEqual({ bookings: 0, confirmed: 0, waiting: 0, nextKickoff: null, expectedMinor: 0, paidMinor: 0 });
  });
});

describe("summarizeToday, the day's edges", () => {
  it("leaves out a Booking that started yesterday and runs past midnight", () => {
    // 23:00 on the 9th to 00:30 on the 10th, Algiers: the API returns it for the 10th because it overlaps.
    const late = b("late", "CONFIRMED", "2026-12-09T22:00:00Z", 5_000, "PAID_AT_VENUE", hydra);
    expect(summarizeToday([late], "2026-12-10", now)).toEqual({ bookings: 0, confirmed: 0, waiting: 0, nextKickoff: null, expectedMinor: 0, paidMinor: 0 });
    expect(summarizeToday([late], "2026-12-09", new Date("2026-12-09T12:00:00Z"))).toMatchObject({ bookings: 1, paidMinor: 500_000 });
  });
});
