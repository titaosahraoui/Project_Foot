import { describe, expect, it } from "vitest";
import { countdownState, deadlineCountdown } from "./countdown";

const HOUR = 3_600_000;

describe("countdownState", () => {
  it("fills the bar with the time that is left", () => {
    expect(countdownState({ remainingMs: 12 * HOUR, totalMs: 24 * HOUR }).fill).toBeCloseTo(0.5);
  });

  it("turns amber in the last fifth", () => {
    expect(countdownState({ remainingMs: 4.7 * HOUR, totalMs: 24 * HOUR }).urgent).toBe(true);
    expect(countdownState({ remainingMs: 4.9 * HOUR, totalMs: 24 * HOUR }).urgent).toBe(false);
    expect(countdownState({ remainingMs: 5 * HOUR, totalMs: 24 * HOUR }).urgent).toBe(false);
  });

  it("stays between empty and full", () => {
    expect(countdownState({ remainingMs: -5, totalMs: 100 })).toMatchObject({ fill: 0, urgent: true });
    expect(countdownState({ remainingMs: 500, totalMs: 100 })).toMatchObject({ fill: 1, urgent: false });
  });

  it("treats a zero total as already over", () => {
    expect(countdownState({ remainingMs: 10, totalMs: 0 })).toMatchObject({ fill: 0, urgent: true });
  });
});

describe("deadlineCountdown", () => {
  const from = "2026-12-20T00:00:00.000Z";
  const deadline = "2026-12-25T00:00:00.000Z"; // 120 h after `from`

  it("says the time left in days and hours while more than a day is left", () => {
    const c = deadlineCountdown({ fromIso: from, deadlineIso: deadline, now: new Date("2026-12-21T20:30:00.000Z") });
    expect(c.left).toBe("3 d 3 h");
    expect(c.urgent).toBe(false);
  });

  it("says hours and minutes under a day, and minutes in the last hour", () => {
    expect(deadlineCountdown({ fromIso: from, deadlineIso: deadline, now: new Date("2026-12-24T18:50:00.000Z") }).left).toBe("5 h 10 min");
    expect(deadlineCountdown({ fromIso: from, deadlineIso: deadline, now: new Date("2026-12-24T23:35:00.000Z") }).left).toBe("25 min");
    expect(deadlineCountdown({ fromIso: from, deadlineIso: deadline, now: new Date("2026-12-24T23:59:30.000Z") }).left).toBe("1 min");
  });

  it("turns amber once a fifth of the time from the start to the deadline is left", () => {
    // A fifth of 120 h is 24 h.
    expect(deadlineCountdown({ fromIso: from, deadlineIso: deadline, now: new Date("2026-12-23T23:00:00.000Z") }).urgent).toBe(false);
    expect(deadlineCountdown({ fromIso: from, deadlineIso: deadline, now: new Date("2026-12-24T00:00:00.000Z") }).urgent).toBe(true);
    expect(deadlineCountdown({ fromIso: from, deadlineIso: deadline, now: new Date("2026-12-24T01:00:00.000Z") }).urgent).toBe(true);
  });

  it("is over once the deadline passes, and never shows a negative time", () => {
    const c = deadlineCountdown({ fromIso: from, deadlineIso: deadline, now: new Date("2026-12-25T00:00:01.000Z") });
    expect(c).toMatchObject({ remainingMs: 0, left: null, fill: 0, urgent: true });
  });
});
