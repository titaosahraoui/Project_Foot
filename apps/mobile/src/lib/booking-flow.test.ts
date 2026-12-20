import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AvailableSlot, GameOption } from "@footconnect/shared";
import {
  bookingSentRoutes,
  bookingDock,
  bookingStepMeter,
  bookingWayOut,
  gameOptionsForWindow,
  gameOptionWords,
  groupSlotsByAlgiersDay,
  orderPitches,
  pitchDistance,
  presentBookingArea,
  recoverFromBookingError,
  recoveryInStack,
  slotTile,
  stepAfterPitch,
} from "./booking-flow";

const opt = (o: Partial<GameOption> & { id: string }): GameOption =>
  ({
    pitchId: "p",
    format: "SEVEN_A_SIDE",
    durationMinutes: 60,
    price: { amountMinor: 5000, currency: "DZD" },
    isActive: true,
    createdAt: "",
    updatedAt: "",
    ...o,
  }) as GameOption;

const sixty = opt({ id: "sixty", format: "FIVE_A_SIDE", durationMinutes: 60, price: { amountMinor: 400000, currency: "DZD" } });
const ninety = opt({ id: "ninety", format: "FIVE_A_SIDE", durationMinutes: 90, price: { amountMinor: 550000, currency: "DZD" } });
const sevenASide = opt({ id: "seven", format: "SEVEN_A_SIDE" });

describe("gameOptionsForWindow", () => {
  it("disables a Game Option longer than the window, with the reason", () => {
    expect(gameOptionsForWindow([ninety, sixty], "FIVE_A_SIDE", 60)).toEqual({
      fitting: [sixty],
      tooLong: [{ option: ninety, reason: "Longer than your 60-min window" }],
      skipStep: true,
    });
  });
  it("counts only fitting options when deciding to skip the step", () => {
    expect(gameOptionsForWindow([ninety, sixty], "FIVE_A_SIDE", 120).skipStep).toBe(false);
  });
  it("leaves out other Formats and inactive options", () => {
    expect(gameOptionsForWindow([sevenASide, { ...sixty, isActive: false }], "FIVE_A_SIDE", 60).fitting).toEqual([]);
  });
});

describe("gameOptionWords", () => {
  it("reads Format, duration and price", () => {
    expect(gameOptionWords(sixty)).toBe("5v5 · 60 min · 4,000 DZD");
  });
  it("leaves the price out when it's shown on its own", () => {
    expect(gameOptionWords(sixty, { price: false })).toBe("5v5 · 60 min");
  });
});

it("puts a Pitch with no fitting Game Option last, with the reason", () => {
  const hydra = { id: "hydra" };
  const casbah = { id: "casbah" };
  const rows = orderPitches([hydra, casbah], new Map([["hydra", [ninety]], ["casbah", [sixty]]]), "FIVE_A_SIDE", 60);
  expect(rows.map((r) => [r.pitch.id, r.fromPriceMinor, r.disabledReason])).toEqual([
    ["casbah", 400000, undefined],
    ["hydra", undefined, "No Game Option fits your 60-min window"],
  ]);
});

describe("groupSlotsByAlgiersDay", () => {
  const slot = (startAt: string, endAt: string): AvailableSlot => ({
    startAt,
    endAt,
    price: { amountMinor: 1, currency: "DZD" },
  });
  const window = { startAt: "2026-11-10T12:00:00.000Z", endAt: "2026-11-11T12:00:00.000Z" };

  it("puts UTC-evening Slots on the next Algiers day and keeps order", () => {
    const g = groupSlotsByAlgiersDay(
      [
        slot("2026-11-10T23:00:00.000Z", "2026-11-11T00:00:00.000Z"), // 00:00 Algiers, Nov 11
        slot("2026-11-10T22:30:00.000Z", "2026-11-10T23:30:00.000Z"), // 23:30 Algiers, Nov 10... ends 00:30
        slot("2026-11-10T18:00:00.000Z", "2026-11-10T19:00:00.000Z"),
      ],
      window,
      new Date("2026-11-01T10:00:00Z"),
    );
    expect(g.map((d) => d.dateStr)).toEqual(["2026-11-10", "2026-11-11"]);
    expect(g[0]!.slots.map((s) => s.startAt)).toEqual([
      "2026-11-10T18:00:00.000Z",
      "2026-11-10T22:30:00.000Z",
    ]);
    expect(g[0]!.label).toBe("Tue 10 Nov");
  });

  it("groups Slots under Algiers day names", () => {
    const dec = { startAt: "2026-12-12T08:00:00.000Z", endAt: "2026-12-13T22:00:00.000Z" };
    const slots: AvailableSlot[] = [
      slot("2026-12-12T18:00:00.000Z", "2026-12-12T19:00:00.000Z"), // Sat 12 Dec, 19:00
      slot("2026-12-13T18:00:00.000Z", "2026-12-13T19:00:00.000Z"), // Sun 13 Dec, 19:00
    ];
    const today = new Date("2026-12-11T20:00:00Z");
    expect(groupSlotsByAlgiersDay(slots, dec, today).map((g) => g.label)).toEqual(["Tomorrow", "Sun 13 Dec"]);
  });

  it("drops Slots outside the window", () => {
    expect(
      groupSlotsByAlgiersDay(
        [
          slot("2026-11-10T11:00:00.000Z", "2026-11-10T12:30:00.000Z"),
          slot("2026-11-11T11:30:00.000Z", "2026-11-11T12:30:00.000Z"),
        ],
        window,
      ),
    ).toEqual([]);
  });
});

describe("recoverFromBookingError", () => {
  const err = (code: string, message: string) => ({ status: 409, body: { code, message } });
  const cases: [string, string, string][] = [
    ["INVENTORY_CONFLICT", "Selected slot is no longer available in pitch inventory", "refresh-slots"],
    ["INVENTORY_CONFLICT", "overlaps with an existing booking", "refresh-slots"],
    ["CONDITIONS_VIOLATION", "Game Option is no longer active", "reload-pitch"],
    ["NOT_FOUND", "Game Option not found for this Pitch", "reload-pitch"],
    ["CONDITIONS_VIOLATION", "Game Option format (A) does not match agreed challenge format (B)", "back-to-pitches"],
    ["CONDITIONS_VIOLATION", "Selected pitch is not active", "back-to-pitches"],
    ["CONDITIONS_VIOLATION", "Requested booking window must be entirely within the accepted challenge window", "back-to-pitches"],
    ["CONDITIONS_VIOLATION", "Pitch distance (9 km) exceeds accepted radius (5 km)", "back-to-pitches"],
    ["STATE_CONFLICT", "Challenge booking deadline has passed", "back-to-challenge"],
    ["STATE_CONFLICT", "Challenge is not in ACCEPTED status (current: EXPIRED)", "back-to-challenge"],
    ["STATE_CONFLICT", "An active booking request already exists for this challenge", "back-to-challenge"],
  ];
  it.each(cases)("%s / %s → %s", (code, message, expected) => {
    expect(recoverFromBookingError(err(code, message)).recovery).toBe(expected);
  });

  it("maps network and unknown errors to retry", () => {
    expect(recoverFromBookingError(new TypeError("Network request failed")).recovery).toBe("retry");
    expect(recoverFromBookingError(err("INTERNAL_ERROR", "boom")).recovery).toBe("retry");
    expect(recoverFromBookingError(null).recovery).toBe("retry");
  });
});

describe("presentBookingArea", () => {
  const now = new Date("2026-06-01T10:00:00Z");
  const future = "2026-06-10T10:00:00Z";
  const past = "2026-05-30T10:00:00Z";
  const mk = (status: string, extra: object = {}) =>
    ({
      status,
      startAt: "2026-06-05T18:00:00Z",
      endAt: "2026-06-05T19:00:00Z",
      priceAmountMinor: 5000,
      currency: "DZD",
      paymentStatus: "UNPAID",
      ownerResponseDeadline: "2026-06-01T12:00:00Z",
      cancellationReason: "Pitch closed",
      pitch: { name: "P", address: "A" },
      ...extra,
    }) as never;
  const viewers = ["organizer", "opposing-captain", "member"] as const;
  const present = (booking: unknown, viewer: (typeof viewers)[number], bookingDeadline = future) =>
    presentBookingArea({ booking: booking as never, viewer, bookingDeadline, now });

  it("no booking: book for organizer only, deadline-passed after deadline", () => {
    expect(present(null, "organizer")).toMatchObject({ status: "book", actions: { book: true } });
    expect(present(null, "opposing-captain").actions.book).toBe(false);
    expect(present(null, "member").status).toBe("book");
    const late = present(null, "organizer", past);
    expect(late.status).toBe("deadline-passed");
    expect(late.actions.book).toBe(false);
  });

  it("pending shows time left; only organizer can cancel", () => {
    const o = present(mk("PENDING_OWNER_CONFIRMATION"), "organizer");
    expect(o.status).toBe("waiting-for-owner");
    expect(o.timeLeftMs).toBe(2 * 3600_000);
    expect(o.actions.cancel).toBe(true);
    for (const v of ["opposing-captain", "member"] as const) {
      expect(present(mk("PENDING_OWNER_CONFIRMATION"), v).actions.cancel).toBe(false);
    }
  });

  it("confirmed shows details and flags late cancellation within 6h", () => {
    const early = present(mk("CONFIRMED"), "organizer");
    expect(early.status).toBe("confirmed");
    expect(early.details).toMatchObject({ address: "A", paymentStatus: "UNPAID" });
    expect(early.actions).toMatchObject({ cancel: true, lateCancellationWarning: false });
    const soon = present(mk("CONFIRMED", { startAt: "2026-06-01T14:00:00Z" }), "organizer");
    expect(soon.actions.lateCancellationWarning).toBe(true);
    expect(present(mk("CONFIRMED"), "member").actions.cancel).toBe(false);
  });

  it.each([
    ["DECLINED", "declined"],
    ["EXPIRED", "expired"],
    ["CANCELLED_BY_OWNER", "cancelled-by-owner"],
  ])("%s: Book again gated by deadline and role", (api, status) => {
    const o = present(mk(api), "organizer");
    expect(o).toMatchObject({ status, reason: "Pitch closed", actions: { bookAgain: true } });
    expect(present(mk(api), "organizer", past).actions.bookAgain).toBe(false);
    expect(present(mk(api), "organizer", past).status).toBe(status);
    for (const v of ["opposing-captain", "member"] as const) {
      const a = present(mk(api), v).actions;
      expect(a.bookAgain || a.book || a.cancel).toBe(false);
    }
  });

  it("cancelled by team: plain book, no book again", () => {
    const a = present(mk("CANCELLED_BY_TEAM"), "organizer");
    expect(a.status).toBe("cancelled-by-team");
    expect(a.actions).toMatchObject({ book: true, bookAgain: false });
    expect(present(mk("CANCELLED_BY_TEAM"), "organizer", past).actions.book).toBe(false);
  });
});

describe("bookingSentRoutes", () => {
  const flow = ["ChoosePitch", "ChooseGameOption", "ChooseSlot", "BookingReview"].map((name) => ({
    name,
  }));
  const playHome = { name: "PlayHome" };
  const challengePage = (challengeId: string) => ({
    name: "ChallengeDetail",
    params: { challengeId },
  });
  it("returns to the challenge page the flow started from", () => {
    expect(bookingSentRoutes([playHome, challengePage("c1"), ...flow], "c1")).toEqual([
      playHome,
      challengePage("c1"),
    ]);
  });
  it("ends on the challenge page when Home opened the flow", () => {
    expect(bookingSentRoutes([playHome, ...flow], "c1")).toEqual([playHome, challengePage("c1")]);
  });
  it("ends on the challenge page when the flow is the whole stack", () => {
    expect(bookingSentRoutes(flow, "c1")).toEqual([challengePage("c1")]);
  });
  it("opens this challenge's page when another challenge's page sits below the flow", () => {
    expect(bookingSentRoutes([challengePage("c0"), ...flow], "c1")).toEqual([
      challengePage("c0"),
      challengePage("c1"),
    ]);
  });
});

describe("bookingWayOut", () => {
  it.each([
    ["refresh-slots", "Choose another Slot"],
    ["reload-pitch", "Choose another Game Option"],
    ["back-to-pitches", "Choose another Pitch"],
    ["back-to-challenge", "Back to the challenge"],
  ] as const)("%s → %s", (recovery, label) => {
    expect(bookingWayOut(recovery)).toBe(label);
  });
  it("keeps Send Booking request when a retry is the way out", () => {
    expect(bookingWayOut("retry")).toBe("Send Booking request");
  });
});

describe("bookingStepMeter", () => {
  it("starts on the Pitch, with the other steps still to come", () => {
    expect(bookingStepMeter(1)).toEqual({
      subtitle: "Step 1 of 3 · Choose a Pitch",
      segments: [
        { number: 1, word: "Pitch", state: "current" },
        { number: 2, word: "Game Option", state: "todo" },
        { number: 3, word: "Slot", state: "todo" },
      ],
      label: "Step 1 of 3: Pitch, now. Game Option, next. Slot, next.",
    });
  });
  it("marks the steps behind the current one as chosen", () => {
    const meter = bookingStepMeter(3);
    expect(meter.subtitle).toBe("Step 3 of 3 · Choose a Slot");
    expect(meter.segments.map((s) => s.state)).toEqual(["done", "done", "current"]);
    expect(meter.label).toBe("Step 3 of 3: Pitch, chosen. Game Option, chosen. Slot, now.");
  });
});

describe("bookingDock", () => {
  it("says what's missing, in grey, until there's a choice", () => {
    expect(bookingDock({ step: 2, chosen: false })).toEqual({ variant: "missing", label: "Choose a Game Option" });
    expect(bookingDock({ step: 3 })).toEqual({ variant: "missing", label: "Choose a Slot" });
  });
  it("is the lime Continue once a Game Option is chosen", () => {
    expect(bookingDock({ step: 2, chosen: true })).toEqual({ variant: "lime", label: "Continue" });
  });
  it("names the chosen Slot's Algiers kick-off on Review Booking", () => {
    expect(bookingDock({ step: 3, slotStartAt: "2026-12-12T18:00:00.000Z" })).toEqual({
      variant: "lime",
      label: "Review Booking · 19:00",
    });
  });
});

describe("pitchDistance", () => {
  const centre = { lat: 36.75, lng: 3.05 };
  it("measures from the challenge's area centre, one decimal under 10 km", () => {
    expect(pitchDistance(centre, { lat: 36.76, lng: 3.05 })).toEqual({
      value: "1.1",
      unit: "km",
      words: "1.1 km from the agreed area",
    });
  });
  it("rounds to whole kilometres from 10 km", () => {
    expect(pitchDistance(centre, { lat: 36.85, lng: 3.05 }).value).toBe("11");
  });
  it("reads 0.0 for a Pitch at the centre", () => {
    expect(pitchDistance(centre, centre).value).toBe("0.0");
  });
});

describe.each(["America/Los_Angeles", "Pacific/Kiritimati"])("Slots on a phone set to %s", (zone) => {
  let saved: string | undefined;
  beforeAll(() => {
    saved = process.env.TZ;
    process.env.TZ = zone;
  });
  afterAll(() => {
    process.env.TZ = saved;
  });

  const slot = (startAt: string, endAt: string): AvailableSlot => ({
    startAt,
    endAt,
    price: { amountMinor: 1, currency: "DZD" },
  });
  const window = { startAt: "2026-12-12T08:00:00.000Z", endAt: "2026-12-13T22:00:00.000Z" };
  const now = new Date("2026-12-11T20:00:00Z"); // Fri 11 Dec, 21:00 in Algiers
  // Sun 13 Dec, 00:30 in Algiers; still Saturday afternoon in Los Angeles.
  const late = slot("2026-12-12T23:30:00.000Z", "2026-12-13T00:30:00.000Z");
  const evening = slot("2026-12-12T18:00:00.000Z", "2026-12-12T19:00:00.000Z"); // Sat 12 Dec, 19:00 in Algiers

  it("groups Slots by Algiers day, not the phone's", () => {
    const groups = groupSlotsByAlgiersDay([late, evening], window, now);
    expect(groups.map((g) => [g.dateStr, g.label, g.slots.length])).toEqual([
      ["2026-12-12", "Tomorrow", 1],
      ["2026-12-13", "Sun 13 Dec", 1],
    ]);
  });

  it("shows each tile's Algiers kick-off, and says its range and whether it's chosen", () => {
    expect(slotTile(evening, now, false)).toEqual({ time: "19:00", label: "Tomorrow, 19:00–20:00" });
    expect(slotTile(late, now, true)).toEqual({ time: "00:30", label: "Sun 13 Dec, 00:30–01:30, chosen" });
  });
});

describe("stepAfterPitch", () => {
  it("goes straight to the Slot with the one Game Option that fits", () => {
    expect(stepAfterPitch([ninety, sixty], "FIVE_A_SIDE", 60)).toEqual({ screen: "ChooseSlot", gameOptionId: "sixty" });
  });
  it("opens step 2 when more than one fits, or none does", () => {
    expect(stepAfterPitch([ninety, sixty], "FIVE_A_SIDE", 120)).toEqual({ screen: "ChooseGameOption" });
    expect(stepAfterPitch([ninety], "FIVE_A_SIDE", 60)).toEqual({ screen: "ChooseGameOption" });
  });
});

describe("recoveryInStack", () => {
  const withStep2 = ["PlayHome", "ChallengeDetail", "ChoosePitch", "ChooseGameOption", "ChooseSlot", "BookingReview"];
  const skipped = ["PlayHome", "ChallengeDetail", "ChoosePitch", "ChooseSlot", "BookingReview"];
  it("keeps Choose another Game Option when step 2 is in the stack", () => {
    expect(recoveryInStack("reload-pitch", withStep2)).toBe("reload-pitch");
  });
  it("goes back to the Pitches when step 2 was skipped", () => {
    expect(recoveryInStack("reload-pitch", skipped)).toBe("back-to-pitches");
    expect(bookingWayOut(recoveryInStack("reload-pitch", skipped))).toBe("Choose another Pitch");
  });
  it("leaves the other recoveries alone", () => {
    expect(recoveryInStack("refresh-slots", skipped)).toBe("refresh-slots");
  });
});
