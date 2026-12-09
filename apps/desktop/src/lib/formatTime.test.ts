import { describe, expect, it } from "vitest";
import { ALGIERS_TIMEZONE, formatAlgiersDate, formatAlgiersDateTime, formatAlgiersTime } from "./formatTime";

// 17:00 UTC is 18:00 in Algiers (fixed UTC+1), whatever zone this PC is set to.
const evening = "2026-08-23T17:00:00.000Z";

describe("Algiers time formatting", () => {
  it("uses the Algiers zone", () => {
    expect(ALGIERS_TIMEZONE).toBe("Africa/Algiers");
  });
  it("shows 24h Algiers time", () => {
    expect(formatAlgiersTime(evening)).toBe("18:00");
  });
  it("rolls the date over at Algiers midnight, not UTC midnight", () => {
    expect(formatAlgiersDate("2026-08-23T23:30:00.000Z")).toBe("Mon, Aug 24");
    expect(formatAlgiersTime("2026-08-23T23:30:00.000Z")).toBe("00:30");
  });
  it("joins date and time", () => {
    expect(formatAlgiersDateTime(evening)).toBe("Sun, Aug 23, 18:00");
  });
  it("accepts a Date", () => {
    expect(formatAlgiersTime(new Date(evening))).toBe("18:00");
  });
});
