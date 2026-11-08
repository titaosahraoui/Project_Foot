import { describe, expect, it } from "vitest";
import type { AvailableSlot, GameOption } from "@footconnect/shared";
import {
  groupSlotsByAlgiersDay,
  recoverFromBookingError,
  selectableGameOptions,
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

describe("selectableGameOptions", () => {
  it("filters inactive and other-Format, sorts by Duration then Price", () => {
    const r = selectableGameOptions(
      [
        opt({ id: "a", durationMinutes: 90 }),
        opt({ id: "b", price: { amountMinor: 7000, currency: "DZD" } }),
        opt({ id: "c" }),
        opt({ id: "d", isActive: false }),
        opt({ id: "e", format: "FIVE_A_SIDE" }),
      ],
      "SEVEN_A_SIDE",
    );
    expect(r.options.map((o) => o.id)).toEqual(["c", "b", "a"]);
    expect(r.skipStep).toBe(false);
  });

  it("skips only when exactly one remains", () => {
    expect(selectableGameOptions([opt({ id: "a" })], "SEVEN_A_SIDE").skipStep).toBe(true);
    expect(selectableGameOptions([], "SEVEN_A_SIDE")).toEqual({ options: [], skipStep: false });
  });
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
    );
    expect(g.map((d) => d.dateStr)).toEqual(["2026-11-10", "2026-11-11"]);
    expect(g[0]!.slots.map((s) => s.startAt)).toEqual([
      "2026-11-10T18:00:00.000Z",
      "2026-11-10T22:30:00.000Z",
    ]);
    expect(g[0]!.label).toBe("Tue, Nov 10");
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
