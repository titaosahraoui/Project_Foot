import { describe, expect, it } from "vitest";
import {
  bookingCountsOf,
  changeBetween,
  countsInInsights,
  moneyOf,
  occupancyOf,
  requestsOf,
  type CountedBooking,
  type RequestedBooking,
} from "./insights-numbers";

/** A time in Algiers. Monday 11 January 2027 unless the day is given. */
const at = (time: string, day = "2027-01-11") => new Date(`${day}T${time}:00+01:00`);
const range = (from: string, to: string, day?: string) => ({ startAt: at(from, day), endAt: at(to, day) });
const MONDAY = { from: at("00:00"), to: at("00:00", "2027-01-12") };

describe("what counts", () => {
  it.each(["CONFIRMED", "BOOKED", "DID_NOT_COME"] as const)("a %s one does", (status) => {
    expect(countsInInsights({ status })).toBe(true);
  });
  it.each([
    "PENDING_OWNER_CONFIRMATION",
    "DECLINED",
    "EXPIRED",
    "CANCELLED_BY_TEAM",
    "CANCELLED_BY_OWNER",
    "CANCELLED",
  ] as const)("a %s one doesn't", (status) => {
    expect(countsInInsights({ status })).toBe(false);
  });
});

describe("money and how many", () => {
  const now = at("20:00");
  const booking = (over: Partial<CountedBooking>): CountedBooking => ({
    source: "FOOTCONNECT",
    ...range("18:00", "19:00"),
    priceAmountMinor: 400_000,
    paymentStatus: "UNPAID",
    ...over,
  });

  it("puts each price in one place", () => {
    const money = moneyOf(
      [
        booking({ paymentStatus: "PAID_AT_VENUE", priceAmountMinor: 100 }),
        booking({ paymentStatus: "PAID_AT_VENUE", priceAmountMinor: 200, ...range("21:00", "22:00") }),
        booking({ priceAmountMinor: 1_000 }),
        booking({ priceAmountMinor: 2_000, source: "DIRECT", ...range("19:00", "20:00") }), // Ends now.
        booking({ priceAmountMinor: 10_000, ...range("19:30", "20:30") }), // Still being played.
        booking({ priceAmountMinor: 20_000, ...range("21:00", "22:00") }),
        booking({ paymentStatus: "WAIVED", priceAmountMinor: 100_000 }),
        booking({ paymentStatus: "WAIVED", priceAmountMinor: 200_000, ...range("21:00", "22:00") }),
      ],
      now,
    );
    expect(money).toEqual({
      takenAmountMinor: 300,
      unpaidAmountMinor: 3_000,
      unpaidCount: 2,
      waivedAmountMinor: 300_000,
      stillToComeAmountMinor: 30_000,
    });
  });

  it("splits Bookings by where they came from", () => {
    const direct = booking({ source: "DIRECT" });
    expect(bookingCountsOf([booking({}), direct, direct])).toEqual({ total: 3, footConnect: 1, direct: 2 });
  });
});

describe("requests", () => {
  const request = (over: Partial<RequestedBooking>): RequestedBooking => ({
    status: "PENDING_OWNER_CONFIRMATION",
    priceAmountMinor: 400_000,
    createdAt: at("08:00"),
    confirmedAt: null,
    declinedAt: null,
    ...over,
  });

  it("follows each one to its answer, with the value of those that expired", () => {
    const confirmedAt = at("08:10");
    const requests = requestsOf([
      request({}),
      request({ status: "CONFIRMED", confirmedAt }),
      request({ status: "CANCELLED_BY_TEAM", confirmedAt }), // After the owner's answer.
      request({ status: "CANCELLED_BY_OWNER", confirmedAt }),
      request({ status: "DECLINED", declinedAt: at("09:00") }),
      request({ status: "EXPIRED", priceAmountMinor: 600_000 }),
      request({ status: "EXPIRED", priceAmountMinor: 700_000 }),
      request({ status: "CANCELLED_BY_TEAM" }),
    ]);
    expect(requests).toEqual({
      received: 8,
      confirmed: 3,
      declined: 1,
      expired: 2,
      expiredAmountMinor: 1_300_000,
      cancelledBeforeAnswer: 1,
      medianAnswerMinutes: 10,
    });
  });

  it("takes the middle time to answer, between the two middle ones when they are even", () => {
    const answered = (...times: string[]) =>
      requestsOf(times.map((time) => request({ status: "CONFIRMED", confirmedAt: at(time) }))).medianAnswerMinutes;
    expect(answered("08:05", "20:00", "08:41")).toBe(41);
    expect(answered("08:30", "20:00", "08:10", "08:05")).toBe(20);
    expect(answered()).toBeNull();
  });
});

describe("occupancy", () => {
  const occupancy = (
    pitch: Partial<Parameters<typeof occupancyOf>[0][number]>,
    period = MONDAY,
    now = at("00:00", "2027-02-01"),
  ) => occupancyOf([{ open: [], closures: [], booked: [], ...pitch }], period, now);
  const cells = (result: ReturnType<typeof occupancyOf>) =>
    result.hours.map((h) => [h.dayOfWeek, h.hour, h.bookedMinutes, h.openMinutes]);

  it("is booked time over open time", () => {
    const result = occupancy({ open: [range("16:00", "20:00")], booked: [range("17:00", "18:30")] });
    expect(result).toMatchObject({ percent: 38, bookedMinutes: 90, openMinutes: 240 });
    expect(result.hours).toEqual([
      { dayOfWeek: 1, hour: 16, percent: 0, bookedMinutes: 0, openMinutes: 60 },
      { dayOfWeek: 1, hour: 17, percent: 100, bookedMinutes: 60, openMinutes: 60 },
      { dayOfWeek: 1, hour: 18, percent: 50, bookedMinutes: 30, openMinutes: 60 },
      { dayOfWeek: 1, hour: 19, percent: 0, bookedMinutes: 0, openMinutes: 60 },
    ]);
  });

  it("adds up the same hour of each week, and of each Pitch", () => {
    const pitch = {
      open: [range("20:00", "21:00"), range("20:00", "21:00", "2027-01-18")],
      closures: [],
      booked: [range("20:00", "21:00")],
    };
    const twoWeeks = { from: MONDAY.from, to: at("00:00", "2027-01-25") };
    const result = occupancyOf([pitch, pitch], twoWeeks, at("00:00", "2027-02-01"));
    expect(result.hours).toEqual([{ dayOfWeek: 1, hour: 20, percent: 50, bookedMinutes: 120, openMinutes: 240 }]);
  });

  it("has two windows in one day, and no cell between them", () => {
    const result = occupancy({
      open: [range("09:00", "10:00"), range("20:30", "22:00")],
      booked: [range("09:30", "10:00"), range("20:30", "21:00")],
    });
    expect(result).toMatchObject({ percent: 40, bookedMinutes: 60, openMinutes: 150 });
    expect(cells(result)).toEqual([[1, 9, 30, 60], [1, 20, 30, 30], [1, 21, 0, 60]]);
  });

  it("puts each part of a Booking across midnight in its own day and period", () => {
    const night = { startAt: at("23:00"), endAt: at("01:00", "2027-01-12") };
    const pitch = { open: [{ startAt: at("22:00"), endAt: at("02:00", "2027-01-12") }], booked: [night] };
    const twoDays = { from: MONDAY.from, to: at("00:00", "2027-01-13") };
    expect(cells(occupancy(pitch, twoDays))).toEqual([[1, 22, 0, 60], [1, 23, 60, 60], [2, 0, 60, 60], [2, 1, 0, 60]]);
    expect(cells(occupancy(pitch))).toEqual([[1, 22, 0, 60], [1, 23, 60, 60]]);
  });

  it("takes a Closure over part of an hour out of the open time, and out of what is booked in it", () => {
    const result = occupancy({
      open: [range("18:00", "20:00")],
      closures: [range("18:45", "19:15")],
      booked: [range("18:30", "19:30")],
    });
    expect(result).toMatchObject({ percent: 33, bookedMinutes: 30, openMinutes: 90 });
    expect(cells(result)).toEqual([[1, 18, 15, 45], [1, 19, 15, 45]]);
  });

  it("counts a time booked twice once", () => {
    const result = occupancy({
      open: [range("18:00", "22:00")],
      booked: [range("19:00", "20:30"), range("18:00", "19:30"), range("18:00", "19:00")],
    });
    expect(result).toMatchObject({ bookedMinutes: 150, openMinutes: 240 });
  });

  it("leaves out what is booked outside Operating Hours", () => {
    const result = occupancy({
      open: [range("18:00", "20:00")],
      booked: [range("08:00", "09:00"), range("19:30", "21:00")],
    });
    expect(result).toMatchObject({ percent: 25, bookedMinutes: 30, openMinutes: 120 });
  });

  it("is a dash, not 0%, for a Pitch without hours or closed all the time", () => {
    expect(occupancy({ booked: [range("18:00", "19:00")] })).toEqual({
      percent: null,
      bookedMinutes: 0,
      openMinutes: 0,
      hours: [],
    });
    const closed = occupancy({ open: [range("18:00", "19:00")], closures: [range("00:00", "23:00")] });
    expect(closed.percent).toBeNull();
    expect(cells(closed)).toEqual([[1, 18, 0, 0]]);
  });

  it("counts only time that has passed, and keeps the hours to come without a percentage", () => {
    const result = occupancy(
      { open: [range("18:00", "21:00")], booked: [range("18:00", "21:00")] },
      MONDAY,
      at("19:30"),
    );
    expect(result).toMatchObject({ percent: 100, bookedMinutes: 90, openMinutes: 90 });
    expect(result.hours.map((h) => [h.hour, h.openMinutes, h.percent])).toEqual([[18, 60, 100], [19, 30, 100], [20, 0, null]]);
  });
});

describe("the change from the period before", () => {
  const numbers = (taken: number, bookings: number, percent: number | null) => ({ taken, bookings, percent });

  it("is in percent, and in points for occupancy", () => {
    expect(changeBetween(numbers(108, 3, 46), numbers(100, 4, 41))).toEqual({
      takenPercent: 8,
      bookingsPercent: -25,
      occupancyPoints: 5,
    });
  });

  it("is nothing where there's nothing to compare", () => {
    expect(changeBetween(numbers(108, 3, 46), numbers(0, 1, null))).toEqual({
      takenPercent: null,
      bookingsPercent: 200,
      occupancyPoints: null,
    });
    expect(changeBetween(numbers(108, 3, 46), numbers(0, 0, 0))).toBeNull();
  });
});
