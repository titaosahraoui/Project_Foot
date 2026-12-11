import { describe, expect, it } from "vitest";
import {
  msUntilNextAlgiersDay,
  ALGIERS_TIMEZONE,
  formatAlgiersDate,
  formatAlgiersDateTime,
  formatAlgiersDeadline,
  formatAlgiersLongDate,
  formatAlgiersMediumDate,
  formatAlgiersTime,
  getTodayBoundaries,
  formatTimeRange,
  getWeekBoundaries,
  msUntilNextMinute,
  msUntilNextTick,
  utcIsoToAlgiersLocal,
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
  it("shows medium dates in Algiers across UTC midnight", () => {
    expect(formatAlgiersMediumDate(evening)).toBe("23 Aug 2026");
    expect(formatAlgiersMediumDate("2026-08-23T23:30:00.000Z")).toBe("24 Aug 2026");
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

describe("getWeekBoundaries", () => {
  it("runs Sunday to Saturday in Algiers, as UTC instants", () => {
    // Wednesday 2026-09-16, midday.
    const week = getWeekBoundaries(new Date("2026-09-16T12:00:00.000Z"));
    expect(week.from).toBe("2026-09-12T23:00:00.000Z");
    expect(week.to).toBe("2026-09-19T22:59:59.999Z");
    expect(week.weekLabel).toBe("Sep 13 – Sep 19, 2026");
    expect(week.days.map((d) => d.dateStr)).toEqual([
      "2026-09-13", "2026-09-14", "2026-09-15", "2026-09-16", "2026-09-17", "2026-09-18", "2026-09-19",
    ]);
    expect(week.days[0]).toEqual({ dayOfWeek: 0, dateStr: "2026-09-13", dayLabel: "Sun", dateLabel: "Sep 13", fullLabel: "Sunday, Sep 13" });
    expect(week.days[6]?.dayLabel).toBe("Sat");
  });
  it("is already next week after 23:00 UTC on Saturday", () => {
    // 2026-09-19T23:30Z is Sunday 00:30 in Algiers.
    expect(getWeekBoundaries(new Date("2026-09-19T23:30:00.000Z")).days[0]?.dateStr).toBe("2026-09-20");
  });
  it("moves by whole weeks, across a month and a year", () => {
    const now = new Date("2026-09-16T12:00:00.000Z");
    expect(getWeekBoundaries(now, -1).days[0]?.dateStr).toBe("2026-09-06");
    expect(getWeekBoundaries(now, 3).weekLabel).toBe("Oct 4 – Oct 10, 2026");
    expect(getWeekBoundaries(new Date("2026-12-30T12:00:00.000Z"), 0).weekLabel).toBe("Dec 27 – Jan 2, 2026");
  });
});

describe("utcIsoToAlgiersLocal", () => {
  it("splits an instant into the Algiers date and time", () => {
    expect(utcIsoToAlgiersLocal("2026-09-13T23:30:00.000Z")).toEqual({ dateStr: "2026-09-14", timeStr: "00:30" });
  });
});

describe("formatTimeRange", () => {
  it("joins two minutes-of-day as times", () => {
    expect(formatTimeRange(540, 1320)).toBe("09:00 – 22:00");
  });
});

describe("formatAlgiersLongDate", () => {
  it("names the Algiers day in full", () => {
    expect(formatAlgiersLongDate("2026-12-10T11:00:00Z")).toBe("Thursday 10 December");
  });
  it("uses the Algiers date, not the PC's", () => {
    // 00:30 in Algiers
    expect(formatAlgiersLongDate("2026-12-10T23:30:00Z")).toBe("Friday 11 December");
  });
});

describe("msUntilNextMinute", () => {
  it("waits until the next whole minute", () => {
    expect(msUntilNextMinute(new Date("2026-12-10T17:40:15.250Z"))).toBe(44_750);
    expect(msUntilNextMinute(new Date("2026-12-10T17:40:00.000Z"))).toBe(60_000);
  });
});

describe("msUntilNextTick", () => {
  const now = new Date("2026-12-10T17:40:15.250Z");
  it("wakes at a mid-minute deadline before the next whole minute", () => {
    expect(msUntilNextTick(now, "2026-12-10T17:40:37.000Z")).toBe(21_750);
  });
  it("waits for the next whole minute when the deadline is later or past", () => {
    expect(msUntilNextTick(now, "2026-12-10T18:00:00.000Z")).toBe(44_750);
    expect(msUntilNextTick(now, "2026-12-10T17:00:00.000Z")).toBe(44_750);
    expect(msUntilNextTick(now, null)).toBe(44_750);
  });
});

describe("msUntilNextAlgiersDay", () => {
  it("counts to the next Algiers midnight, which is 23:00 UTC", () => {
    expect(msUntilNextAlgiersDay(new Date("2026-12-10T22:59:00Z"))).toBe(60_000);
    expect(msUntilNextAlgiersDay(new Date("2026-12-10T23:00:00Z"))).toBe(24 * 3_600_000);
    expect(msUntilNextAlgiersDay(new Date("2026-12-10T12:00:00Z"))).toBe(11 * 3_600_000);
  });
});
