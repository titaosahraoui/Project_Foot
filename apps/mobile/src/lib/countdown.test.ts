import { describe, expect, it } from "vitest";
import { countdownState } from "./countdown";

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
