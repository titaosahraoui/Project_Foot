import { describe, expect, it } from "vitest";
import {
  ALGIERS_OFFSET_MS,
  algiersToUtcIso,
  formatAlgiersDateTime,
  formatAlgiersTimeRange,
  getAlgiersNow,
  getAvailabilityCountdown,
  utcToAlgiersComponents,
} from "./algiers-time";

describe("Algiers Time & Matchmaking Controls (M06-T05)", () => {

  describe("Algiers local time conversion (UTC+1 single conversion)", () => {
    it("converts local Algiers datetime to UTC ISO once", () => {
      // 2026-10-05 18:30 Algiers time is 2026-10-05 17:30 UTC
      const utcIso = algiersToUtcIso("2026-10-05", "18:30");
      expect(utcIso).toBe("2026-10-05T17:30:00.000Z");
    });

    it("converts midnight Algiers time across date boundary", () => {
      // 2026-10-05 00:30 Algiers time is 2026-10-04 23:30 UTC
      const utcIso = algiersToUtcIso("2026-10-05", "00:30");
      expect(utcIso).toBe("2026-10-04T23:30:00.000Z");
    });

    it("correctly extracts Algiers components from UTC ISO", () => {
      const comp = utcToAlgiersComponents("2026-10-05T17:30:00.000Z");
      expect(comp.dateStr).toBe("2026-10-05");
      expect(comp.timeStr).toBe("18:30");
      expect(comp.hours).toBe(18);
      expect(comp.minutes).toBe(30);
    });

    it("formats Algiers time range with duration", () => {
      const startUtc = "2026-10-05T17:00:00.000Z"; // 18:00 Algiers
      const endUtc = "2026-10-05T19:00:00.000Z"; // 20:00 Algiers
      const formatted = formatAlgiersTimeRange(startUtc, endUtc);
      expect(formatted).toContain("18:00 – 20:00");
      expect(formatted).toContain("120m");
    });
  });

  describe("Countdown and Status Copy for all states", () => {
    const startUtc = "2026-10-04T20:00:00.000Z";
    const endUtc = "2026-10-04T22:00:00.000Z";
    const expiresUtc = startUtc;

    it("shows countdown when OPEN and future", () => {
      const cd = getAvailabilityCountdown(
        "OPEN",
        startUtc,
        endUtc,
        expiresUtc,
        new Date("2026-10-04T12:00:00.000Z"),
      );
      expect(cd.headline).toContain("Starts in 8h");
      expect(cd.isExpired).toBe(false);
    });

    it("shows window in progress when OPEN and during match window", () => {
      const cd = getAvailabilityCountdown(
        "OPEN",
        startUtc,
        endUtc,
        endUtc, // expires at end of window
        new Date("2026-10-04T21:00:00.000Z"),
      );
      expect(cd.headline).toBe("Window In Progress");
      expect(cd.isExpired).toBe(false);
    });

    it("shows expired state when EXPIRED or past end", () => {
      const cd = getAvailabilityCountdown(
        "EXPIRED",
        startUtc,
        endUtc,
        expiresUtc,
        new Date("2026-10-04T23:00:00.000Z"),
      );
      expect(cd.headline).toBe("Expired");
      expect(cd.isExpired).toBe(true);
    });

    it("shows cancelled state when CANCELLED", () => {
      const cd = getAvailabilityCountdown(
        "CANCELLED",
        startUtc,
        endUtc,
        expiresUtc,
        new Date("2026-10-04T12:00:00.000Z"),
      );
      expect(cd.headline).toBe("Window Cancelled");
      expect(cd.isExpired).toBe(true);
    });

    it("shows matched state when MATCHED", () => {
      const cd = getAvailabilityCountdown(
        "MATCHED",
        startUtc,
        endUtc,
        expiresUtc,
        new Date("2026-10-04T12:00:00.000Z"),
      );
      expect(cd.headline).toBe("Match Found");
      expect(cd.isExpired).toBe(false);
    });
  });
});
