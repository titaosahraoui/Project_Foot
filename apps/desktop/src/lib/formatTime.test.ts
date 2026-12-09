import { describe, expect, it } from "vitest";
import {
  ALGIERS_TIMEZONE,
  formatAlgiersDate,
  formatAlgiersDateTime,
  formatAlgiersDeadline,
  formatAlgiersTime,
  getTodayBoundaries,
} from "./formatTime";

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

describe("getTodayBoundaries", () => {
  it("spans Algiers midnight to midnight, as UTC instants", () => {
    const today = getTodayBoundaries(new Date("2026-08-23T12:00:00.000Z"));
    expect(today.from).toBe("2026-08-22T23:00:00.000Z");
    expect(today.to).toBe("2026-08-23T22:59:59.999Z");
    expect(today.dateStr).toBe("2026-08-23");
    expect(today.label).toBe("Sun, Aug 23");
  });
  it("is already tomorrow after 23:00 UTC", () => {
    const today = getTodayBoundaries(new Date("2026-08-23T23:30:00.000Z"));
    expect(today.dateStr).toBe("2026-08-24");
    expect(today.from).toBe("2026-08-23T23:00:00.000Z");
  });
});

describe("formatAlgiersDeadline", () => {
  const now = new Date("2026-08-23T12:00:00.000Z");
  it("says when the deadline has passed", () => {
    expect(formatAlgiersDeadline("2026-08-23T11:59:00.000Z", now)).toMatchObject({
      relative: "Deadline passed",
      isUrgent: true,
      isPast: true,
    });
  });
  it("counts minutes under an hour", () => {
    expect(formatAlgiersDeadline("2026-08-23T12:45:00.000Z", now)).toMatchObject({ relative: "45m left", isUrgent: true });
  });
  it("counts hours and minutes up to a day", () => {
    expect(formatAlgiersDeadline("2026-08-23T17:30:00.000Z", now)).toMatchObject({ relative: "5h 30m left", isUrgent: false });
  });
  it("is urgent under four hours", () => {
    expect(formatAlgiersDeadline("2026-08-23T15:59:00.000Z", now).isUrgent).toBe(true);
    expect(formatAlgiersDeadline("2026-08-23T16:00:00.000Z", now).isUrgent).toBe(false);
  });
  it("counts days past a day", () => {
    expect(formatAlgiersDeadline("2026-08-25T15:00:00.000Z", now).relative).toBe("2d 3h left");
  });
  it("formats the deadline in Algiers", () => {
    expect(formatAlgiersDeadline("2026-08-23T17:00:00.000Z", now).formatted).toBe("Sun, Aug 23, 18:00");
  });
});
