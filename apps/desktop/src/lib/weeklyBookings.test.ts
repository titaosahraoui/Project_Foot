import { ApiError } from "@footconnect/api-client";
import type { DirectBooking, GameOption, WeeklyBooking, WeeklyBookingCheck } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { changedDirectBookingForm, newDirectBookingForm, OTHER_GAME } from "./directBookings";
import {
  agreementCopy,
  canExtend,
  checkFollowingChange,
  checkRepeatUntil,
  defaultRepeatUntil,
  nextWeeklyDate,
  planWeeklyDates,
  readWeeklyCheck,
  weeklyCheckInput,
  weeklyEnding,
} from "./weeklyBookings";

const PITCH = "11111111-1111-4111-8111-111111111111";
const five60 = {
  id: "22222222-2222-4222-8222-222222222222",
  pitchId: PITCH,
  format: "FIVE_A_SIDE",
  durationMinutes: 60,
  price: { amountMinor: 400_000, currency: "DZD" },
  isActive: true,
} as GameOption;

// A Tuesday. 26 weeks later is 29 June 2027.
const today = "2026-12-29";

const date = (startAt: string, patch: Partial<WeeklyBookingCheck["dates"][number]> = {}) => ({
  startAt,
  endAt: new Date(new Date(startAt).getTime() + 3_600_000).toISOString(),
  clashes: [],
  warnings: [],
  ...patch,
});
const closure = { kind: "CLOSURE" as const, id: PITCH, startAt: "2027-01-05T00:00:00.000Z", endAt: "2027-01-06T00:00:00.000Z" };
const free = date("2026-12-29T19:00:00.000Z");
const closed = date("2027-01-05T19:00:00.000Z", { clashes: [closure] });
const early = date("2027-01-12T19:00:00.000Z", { warnings: ["OUTSIDE_OPERATING_HOURS"] });

describe("how long a Weekly Booking repeats", () => {
  it("offers 26 dates, or fewer when they would pass 26 weeks from today", () => {
    expect(defaultRepeatUntil("2026-12-29", today)).toBe("2027-06-22");
    expect(defaultRepeatUntil("2027-01-12", today)).toBe("2027-06-29");
  });

  it("ends from the first date to 26 weeks from today", () => {
    expect(checkRepeatUntil("2027-06-29", "2026-12-29", today)).toBeNull();
    expect(checkRepeatUntil("", "2026-12-29", today)).toBe("Choose the last day.");
    expect(checkRepeatUntil(defaultRepeatUntil("2027-07-06", today), "2027-07-06", today)).toBe("A Weekly Booking starts and ends within 26 weeks from today.");
    expect(checkRepeatUntil(defaultRepeatUntil("", today), "", today)).toBeNull();
    expect(checkRepeatUntil("2026-12-28", "2026-12-29", today)).toBe("Choose Tue, Dec 29 or a later day.");
    expect(checkRepeatUntil("2027-06-30", "2026-12-29", today)).toBe("Choose Tue, Jun 29 or an earlier day: at most 26 weeks from today.");
  });

  it("extends from the first date after its end, and none before today", () => {
    const tuesdays = { dayOfWeek: 2, endDay: "2027-01-12" };
    expect(nextWeeklyDate(tuesdays, today)).toBe("2027-01-19");
    expect(nextWeeklyDate({ ...tuesdays, endDay: "2027-01-14" }, today)).toBe("2027-01-19");
    expect(nextWeeklyDate({ ...tuesdays, endDay: "2026-12-01" }, today)).toBe("2026-12-29");
    expect(nextWeeklyDate({ ...tuesdays, endDay: "2026-12-01" }, "2026-12-30")).toBe("2027-01-05");
  });
});

describe("canExtend", () => {
  const running = { dayOfWeek: 2, endDay: "2027-06-22", stoppedAt: null, customerName: "Karim" };

  it("is for a running group that has a later date within 26 weeks", () => {
    expect(canExtend(running, today)).toBe(true);
    expect(canExtend({ ...running, endDay: "2027-06-29" }, today)).toBe(false);
    expect(canExtend({ ...running, stoppedAt: "2026-12-28T10:00:00.000Z" }, today)).toBe(false);
    expect(canExtend({ ...running, customerName: null }, today)).toBe(false);
  });
});

describe("the check before saving", () => {
  const form = newDirectBookingForm({ pitchId: PITCH, startAt: "2026-12-29T19:00:00.000Z" }, new Date("2026-12-29T17:40:00Z"));

  it("runs before the customer's name is typed, and never carries it", () => {
    const check = weeklyCheckInput(form, five60, "2027-01-12", today);
    expect(check).toMatchObject({ endDay: "2027-01-12", first: { pitchId: PITCH, startAt: "2026-12-29T19:00:00.000Z", gameOptionId: five60.id } });
    expect(weeklyCheckInput({ ...form, customerName: "Karim", customerPhone: "0550123456", note: "Bibs", priceDzd: "1" }, five60, "2027-01-12", today)).toEqual(check);
    expect(weeklyCheckInput({ ...form, game: OTHER_GAME, durationMinutes: 90 }, undefined, "2027-01-12", today)?.first).toMatchObject({ durationMinutes: 90 });
  });

  it("waits for a day and an end that can be saved", () => {
    expect(weeklyCheckInput({ ...form, dateStr: "" }, five60, "2027-01-12", today)).toBeNull();
    expect(weeklyCheckInput({ ...form, dateStr: "2026-12-28" }, five60, "2027-01-12", today)).toBeNull();
    expect(weeklyCheckInput(form, five60, "2027-12-12", today)).toBeNull();
  });

  it("asks nothing when every date is free", () => {
    expect(planWeeklyDates({ dates: [free] })).toMatchObject({ adds: 1, leaveOut: [], acceptWarnings: false, question: null });
  });

  it("leaves out the dates that clash, and asks again when they are not the same", () => {
    const plan = planWeeklyDates({ dates: [free, closed, early] });
    expect(plan).toMatchObject({ free: [free], clashing: [closed], warned: [early], adds: 2, leaveOut: [closed.startAt], acceptWarnings: true });
    expect(plan.question).toBe(planWeeklyDates({ dates: [free, closed, early] }).question);
    expect(plan.question).not.toBe(planWeeklyDates({ dates: [closed, early, date(free.startAt, { clashes: [closure] })] }).question);
  });

  it("says what the owner agrees to", () => {
    expect(agreementCopy(planWeeklyDates({ dates: [free, closed] }))).toEqual({ what: "1 date is taken or closed.", button: "Leave out 1, add 1" });
    expect(agreementCopy(planWeeklyDates({ dates: [free, early] }))).toEqual({
      what: "1 date is outside Operating Hours or inside the Buffer.",
      button: "Add anyway",
    });
    expect(agreementCopy(planWeeklyDates({ dates: [closed, closed, early, early] }))).toEqual({
      what: "2 dates are taken or closed. 2 dates are outside Operating Hours or inside the Buffer.",
      button: "Leave out 2, add 2",
    });
    expect(agreementCopy(planWeeklyDates({ dates: [closed] }))).toEqual({ what: "Every date is taken or closed.", button: null });
  });

  it("reads the new list when saving is refused, and leaves other refusals alone", () => {
    const details = { dates: [free, closed] };
    expect(readWeeklyCheck(new ApiError(409, "taken", { code: "INVENTORY_CONFLICT", details }))).toEqual(details);
    expect(readWeeklyCheck(new ApiError(422, "warned", { code: "CONDITIONS_VIOLATION", details }))).toEqual(details);
    expect(readWeeklyCheck(new ApiError(422, "too far", { code: "CONDITIONS_VIOLATION" }))).toBeNull();
    expect(readWeeklyCheck(new Error("offline"))).toBeNull();
  });
});

describe("changing this date and the following ones", () => {
  const karim = {
    id: "44444444-4444-4444-8444-444444444444",
    pitchId: PITCH,
    startAt: "2026-12-29T19:00:00.000Z",
    durationMinutes: 60,
    gameOptionId: five60.id,
    format: "FIVE_A_SIDE",
    priceAmountMinor: 350_000,
    customerName: "Karim",
    customerPhone: "0550 12 34 56",
    note: null,
  } as DirectBooking;
  const start = changedDirectBookingForm(karim, [five60]);

  it("sends only the customer, price and note that changed", () => {
    expect(checkFollowingChange({ ...start, priceDzd: "4500", customerPhone: "", note: "Bibs" }, five60, karim, today)).toEqual({
      ok: true,
      input: { fromDirectBookingId: karim.id, priceAmountMinor: 450_000, customerPhone: null, note: "Bibs" },
    });
  });

  it("says so when nothing changed, rather than pretending to save", () => {
    expect(checkFollowingChange(start, five60, karim, today)).toEqual({
      ok: false,
      problems: [{ field: "booking-customer", message: "Change the customer, price or note first." }],
    });
  });
});

describe("weeklyEnding", () => {
  it("names the group and how many dates are left", () => {
    const weekly = { dayOfWeek: 2, startMinute: 1200, customerName: "Karim", datesLeft: 2 } as WeeklyBooking;
    expect(weeklyEnding(weekly)).toBe("Tuesday 20:00, Karim: 2 dates left");
    expect(weeklyEnding({ ...weekly, datesLeft: 1 })).toBe("Tuesday 20:00, Karim: 1 date left");
  });
});
