import { ApiError } from "@footconnect/api-client";
import type { DirectBooking, GameOption } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import {
  changedDirectBookingForm,
  checkDirectBookingChange,
  checkNewDirectBooking,
  chosenGameOption,
  clashCopy,
  directBookingStatus,
  newDirectBookingForm,
  OTHER_GAME,
  readObstacle,
  warningCopy,
  type DirectBookingForm,
} from "./directBookings";

const PITCH = "11111111-1111-4111-8111-111111111111";
const option = (id: string, durationMinutes: number, dzd: number) =>
  ({ id, pitchId: PITCH, format: "FIVE_A_SIDE", durationMinutes, price: { amountMinor: dzd * 100, currency: "DZD" }, isActive: true }) as GameOption;
const five60 = option("22222222-2222-4222-8222-222222222222", 60, 6000);
const five90 = option("33333333-3333-4333-8333-333333333333", 90, 8500);
const options = [five60, five90];

// Tuesday 29 December 2026, 18:40 in Algiers.
const now = new Date("2026-12-29T17:40:00Z");
const today = "2026-12-29";

const form = (patch: Partial<DirectBookingForm> = {}): DirectBookingForm => ({
  ...newDirectBookingForm({ pitchId: PITCH, startAt: "2026-12-29T19:00:00.000Z" }, now),
  customerName: "Karim",
  ...patch,
});

const karim: DirectBooking = {
  id: "44444444-4444-4444-8444-444444444444",
  pitchId: PITCH,
  weeklyBookingId: null,
  startAt: "2026-12-29T19:00:00.000Z",
  endAt: "2026-12-29T20:00:00.000Z",
  durationMinutes: 60,
  gameOptionId: five60.id,
  format: "FIVE_A_SIDE",
  priceAmountMinor: 500_000,
  currency: "DZD",
  customerName: "Karim",
  customerPhone: "0550 12 34 56",
  note: null,
  status: "BOOKED",
  paymentStatus: "UNPAID",
  createdAt: "2026-12-28T10:00:00.000Z",
  updatedAt: "2026-12-28T10:00:00.000Z",
};

describe("a new Direct Booking", () => {
  it("needs only a name after a click on the board: the first Game Option sets the rest", () => {
    expect(checkNewDirectBooking(form(), chosenGameOption(form(), options), today)).toEqual({
      ok: true,
      input: { pitchId: PITCH, startAt: "2026-12-29T19:00:00.000Z", gameOptionId: five60.id, priceAmountMinor: 600_000, customerName: "Karim" },
    });
  });

  it("starts at the next half-hour when no time was chosen, tomorrow when that is past midnight", () => {
    expect(newDirectBookingForm({ pitchId: PITCH }, now)).toMatchObject({ dateStr: "2026-12-29", timeStr: "19:00" });
    expect(newDirectBookingForm({ pitchId: PITCH }, new Date("2026-12-29T22:45:00Z"))).toMatchObject({ dateStr: "2026-12-30", timeStr: "00:00" });
    expect(newDirectBookingForm({ pitchId: PITCH, dateStr: "2027-01-03" }, now)).toMatchObject({ dateStr: "2027-01-03", timeStr: "19:00" });
  });

  it("sends what the owner types in place of a Game Option", () => {
    const typed = form({ game: OTHER_GAME, durationMinutes: 120, format: "", priceDzd: "4 000", customerPhone: " 0550 12 34 56 ", note: " Birthday " });
    expect(checkNewDirectBooking(typed, chosenGameOption(typed, options), today)).toEqual({
      ok: true,
      input: {
        pitchId: PITCH,
        startAt: "2026-12-29T19:00:00.000Z",
        durationMinutes: 120,
        priceAmountMinor: 400_000,
        customerName: "Karim",
        customerPhone: "0550 12 34 56",
        note: "Birthday",
      },
    });
  });

  it("lists every problem in field order", () => {
    const bad = form({ dateStr: "2026-12-28", customerName: " ", customerPhone: "abc", priceDzd: "4k" });
    const check = checkNewDirectBooking(bad, five60, today);
    expect(check.ok ? [] : check.problems).toEqual([
      { field: "booking-date", message: "Choose today or a later day." },
      { field: "booking-customer", message: "Enter the customer's name." },
      { field: "booking-phone", message: "Enter a phone number, like 0550 12 34 56, or leave it empty." },
      { field: "booking-price", message: "Enter the price in whole dinars. It can be 0." },
    ]);
  });

  it("refuses a price the API can't hold", () => {
    const check = checkNewDirectBooking(form({ priceDzd: "99999999" }), five60, today);
    expect(check).toMatchObject({ ok: false, problems: [{ field: "booking-price" }] });
  });
});

describe("changing a Direct Booking", () => {
  const start = changedDirectBookingForm(karim, options);
  const change = (patch: Partial<DirectBookingForm>) => {
    const next = { ...start, ...patch };
    return checkDirectBookingChange(next, chosenGameOption(next, options), karim, today);
  };

  it("sends nothing when nothing changed, and keeps a price the owner set before", () => {
    expect(start.priceDzd).toBe("5000");
    expect(change({})).toEqual({ ok: true, input: {} });
  });

  it("sends only what changed, and empties what was cleared", () => {
    expect(change({ timeStr: "21:00", customerPhone: "", priceDzd: "4500" })).toEqual({
      ok: true,
      input: { startAt: "2026-12-29T20:00:00.000Z", customerPhone: null, priceAmountMinor: 450_000 },
    });
  });

  it("sends the new Game Option with its price", () => {
    expect(change({ game: five90.id, priceDzd: null })).toEqual({ ok: true, input: { gameOptionId: five90.id, priceAmountMinor: 850_000 } });
  });

  it("shows a Game Option that is no longer offered as Other, and changes nothing by itself", () => {
    const retired = changedDirectBookingForm(karim, [five90]);
    expect(retired).toMatchObject({ game: OTHER_GAME, format: "FIVE_A_SIDE", durationMinutes: 60 });
    expect(checkDirectBookingChange(retired, chosenGameOption(retired, [five90]), karim, today)).toEqual({ ok: true, input: {} });
  });

  it("can correct yesterday's customer, but not move it to another past day", () => {
    const yesterday = { ...karim, startAt: "2026-12-28T19:00:00.000Z", endAt: "2026-12-28T20:00:00.000Z" };
    const old = changedDirectBookingForm(yesterday, options);
    expect(checkDirectBookingChange({ ...old, customerName: "Walid" }, five60, yesterday, today)).toEqual({ ok: true, input: { customerName: "Walid" } });
    expect(checkDirectBookingChange({ ...old, timeStr: "21:00" }, five60, yesterday, today)).toMatchObject({ ok: false, problems: [{ field: "booking-date" }] });
  });
});

describe("why the API refused the time", () => {
  const clash = { kind: "CLOSURE" as const, id: karim.id, startAt: karim.startAt, endAt: karim.endAt };

  it("reads what has the time, and the warnings the owner can accept", () => {
    expect(readObstacle(new ApiError(409, "taken", { code: "INVENTORY_CONFLICT", details: clash }))).toEqual({ kind: "clash", clash });
    expect(readObstacle(new ApiError(422, "warned", { code: "CONDITIONS_VIOLATION", details: { warnings: ["INSIDE_BUFFER"] } }))).toEqual({
      kind: "warnings",
      warnings: ["INSIDE_BUFFER"],
    });
  });

  it("leaves every other refusal to its own message", () => {
    expect(readObstacle(new ApiError(422, "before today", { code: "CONDITIONS_VIOLATION" }))).toBeNull();
    expect(readObstacle(new Error("offline"))).toBeNull();
  });

  it("says what is there and the way out, for each kind", () => {
    const teams = { challengerTeam: { name: "Atlas" }, opponentTeam: { name: "Kouba" } };
    const booking = { ...clash, kind: "BOOKING" as const };
    expect(clashCopy(booking, { ...teams, status: "PENDING_OWNER_CONFIRMATION" })).toEqual({
      what: "Atlas v Kouba asked for 20:00 to 21:00.",
      wayOut: "Decline the request first, or choose another time.",
      action: "Open the request",
    });
    expect(clashCopy(booking, { ...teams, status: "CONFIRMED" })).toMatchObject({ what: "Atlas v Kouba have 20:00 to 21:00.", action: "Open the Booking" });
    expect(clashCopy({ ...clash, kind: "DIRECT_BOOKING" }, karim)).toMatchObject({ what: "Karim has 20:00 to 21:00.", action: "Open the Direct Booking" });
    expect(clashCopy(clash, { reason: "Floodlights" })).toMatchObject({
      what: "The Pitch is closed from Tue, Dec 29, 20:00 to Tue, Dec 29, 21:00: Floodlights.",
      action: "Open the Closures",
    });
    expect(clashCopy({ ...clash, kind: "TOURNAMENT_MATCH" })).toEqual({
      what: "A tournament match has 20:00 to 21:00.",
      wayOut: "Choose another time.",
      action: null,
    });
    // Once both Teams are known the match has a Booking, which the owner can't cancel.
    expect(clashCopy(booking, { ...teams, status: "CONFIRMED", challengeId: null })).toEqual({
      what: "A tournament match, Atlas v Kouba, has 20:00 to 21:00.",
      wayOut: "Choose another time.",
      action: null,
    });
  });

  it("still says what kind it is before its details load", () => {
    expect(clashCopy({ ...clash, kind: "BOOKING" }).what).toBe("A Booking has 20:00 to 21:00.");
    expect(clashCopy({ ...clash, kind: "DIRECT_BOOKING" }).what).toBe("A Direct Booking has 20:00 to 21:00.");
    expect(clashCopy(clash).what).toBe("The Pitch is closed from Tue, Dec 29, 20:00 to Tue, Dec 29, 21:00.");
  });

  it("says so once the time is free", () => {
    const freed = { what: "That time is free now.", wayOut: "You can save again.", action: null };
    expect(clashCopy({ ...clash, kind: "DIRECT_BOOKING" }, { ...karim, status: "CANCELLED" })).toEqual(freed);
    expect(clashCopy({ ...clash, kind: "BOOKING" }, { status: "DECLINED" })).toEqual(freed);
  });

  it("explains each warning", () => {
    expect(warningCopy(["OUTSIDE_OPERATING_HOURS"], 15)).toBe("This time is outside the Pitch's Operating Hours.");
    expect(warningCopy(["OUTSIDE_OPERATING_HOURS", "INSIDE_BUFFER"], 15)).toBe(
      "This time is outside the Pitch's Operating Hours. It starts inside the 15-minute Buffer after another booking.",
    );
  });
});

describe("directBookingStatus", () => {
  it("always says Direct, then where it stands", () => {
    const at = (iso: string) => directBookingStatus(karim, new Date(iso)).label;
    expect(at("2026-12-29T18:00:00Z")).toBe("Direct");
    expect(at("2026-12-29T19:30:00Z")).toBe("Direct, playing now");
    expect(at("2026-12-29T20:00:00Z")).toBe("Direct, played");
    expect(directBookingStatus({ ...karim, status: "DID_NOT_COME" }, now)).toEqual({ label: "Direct, didn't come", tone: "closed" });
    expect(directBookingStatus({ ...karim, status: "CANCELLED" }, now)).toEqual({ label: "Direct, cancelled", tone: "closed" });
  });
});
