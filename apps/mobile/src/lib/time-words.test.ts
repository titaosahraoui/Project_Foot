import { describe, expect, it } from "vitest";
import {
  formatClock,
  formatDate,
  formatDay,
  formatDue,
  formatDuration,
  formatExpiry,
  formatWhen,
  formatWhenRange,
} from "./time-words";

const now = new Date("2026-12-11T20:00:00Z"); // Fri 11 Dec, 21:00 in Algiers

describe("formatDay", () => {
  it("names today, tomorrow, yesterday and further days", () => {
    expect(formatDay("2026-12-11T17:00:00Z", now)).toBe("Today");
    expect(formatDay("2026-12-12T18:00:00Z", now)).toBe("Tomorrow");
    expect(formatDay("2026-12-10T17:00:00Z", now)).toBe("Yesterday");
    expect(formatDay("2026-12-12T18:00:00Z", new Date("2026-12-01T10:00:00Z"))).toBe("Sat 12 Dec");
  });
});

it("gives the date alone, also for today", () => {
  expect(formatDate("2026-12-11T23:30:00Z")).toBe("Sat 12 Dec");
});

describe("formatExpiry", () => {
  it("gives the time once it is close, the weekday within a week, and the date from then on", () => {
    expect(formatExpiry("2026-12-11T21:30:00Z", now)).toBe("Expires today at 22:30.");
    expect(formatExpiry("2026-12-12T18:00:00Z", now)).toBe("Expires tomorrow at 19:00.");
    expect(formatExpiry("2026-12-13T18:00:00Z", now)).toBe("Expires Sunday.");
    expect(formatExpiry("2026-12-17T18:00:00Z", now)).toBe("Expires Thursday.");
    // A week away is the same weekday as today, so the name alone would mislead.
    expect(formatExpiry("2026-12-18T20:00:00Z", now)).toBe("Expires Fri 18 Dec.");
  });
});

describe("formatWhen", () => {
  it("names today, tomorrow and yesterday", () => {
    expect(formatWhen("2026-12-11T17:00:00Z", now)).toBe("Today, 18:00");
    expect(formatWhen("2026-12-12T18:00:00Z", now)).toBe("Tomorrow, 19:00");
    expect(formatWhen("2026-12-10T17:00:00Z", now)).toBe("Yesterday, 18:00");
  });
  it("gives the weekday and date further out", () => {
    expect(formatWhen("2026-12-17T18:00:00Z", now)).toBe("Thu 17 Dec, 19:00");
  });
  it("names the day in Algiers, not on the phone", () => {
    const lateFriday = new Date("2026-12-11T23:30:00Z"); // Sat 00:30 in Algiers
    expect(formatWhen("2026-12-12T18:00:00Z", lateFriday)).toBe("Today, 19:00");
  });
});

describe("formatWhenRange", () => {
  it("writes a range on one day with an en dash", () => {
    expect(formatWhenRange("2026-12-12T18:00:00Z", "2026-12-12T19:00:00Z", now)).toBe(
      "Tomorrow, 19:00–20:00",
    );
  });
  it("writes both days for a range past midnight", () => {
    expect(formatWhenRange("2026-12-12T22:00:00Z", "2026-12-13T00:00:00Z", now)).toBe(
      "Tomorrow, 23:00 – Sun 13 Dec, 01:00",
    );
  });
  it("keeps a range ending exactly at midnight on one day", () => {
    expect(formatWhenRange("2026-12-12T21:00:00Z", "2026-12-12T23:00:00Z", now)).toBe(
      "Tomorrow, 22:00–00:00",
    );
  });
});

describe("formatDue", () => {
  it("counts hours within two days, with the exact time", () => {
    expect(formatDue("2026-12-13T18:00:00Z", now)).toEqual({
      text: "Due in 46 h · Sun 13 Dec, 19:00",
      passed: false,
    });
  });
  it("counts minutes in the last hour", () => {
    expect(formatDue("2026-12-11T20:25:00Z", now)).toEqual({
      text: "Due in 25 min · Today, 21:25",
      passed: false,
    });
  });
  it("gives only the time further out", () => {
    expect(formatDue("2026-12-14T19:27:00Z", now)).toEqual({
      text: "By Mon 14 Dec, 20:27",
      passed: false,
    });
  });
  it("says when a deadline has passed instead of a negative time", () => {
    expect(formatDue("2026-12-11T19:00:00Z", now)).toEqual({
      text: "Deadline passed · Today, 20:00",
      passed: true,
    });
  });
  it("never says 0 min", () => {
    expect(formatDue("2026-12-11T20:00:30Z", now).text).toBe("Due in 1 min · Today, 21:00");
  });
  it("counts a deadline at exactly now as passed", () => {
    expect(formatDue("2026-12-11T20:00:00Z", now).passed).toBe(true);
  });
  it("switches to hours at exactly 60 minutes", () => {
    expect(formatDue("2026-12-11T21:00:00Z", now).text).toBe("Due in 1 h · Today, 22:00");
  });
  it("switches to By at exactly 48 hours", () => {
    expect(formatDue("2026-12-13T20:00:00Z", now).text).toBe("By Sun 13 Dec, 21:00");
  });
});

it("writes durations in minutes", () => {
  expect(formatDuration(60)).toBe("60 min");
  expect(formatDuration(90)).toBe("90 min");
});

it("gives the Algiers time alone, on a 24-hour clock", () => {
  expect(formatClock("2026-12-12T19:00:00Z")).toBe("20:00");
  expect(formatClock("2026-12-12T23:30:00Z")).toBe("00:30");
});
