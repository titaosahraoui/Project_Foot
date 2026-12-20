import { describe, expect, it } from "vitest";
import {
  countUpFrom,
  countUpStart,
  pulseOpacity,
  countUpValue,
  entranceDelayMs,
  pressScale,
  runHaptic,
  springTarget,
} from "./motion-rules";

describe("Reduce Motion", () => {
  it("does nothing for a haptic", () => {
    let fired = 0;
    expect(runHaptic(true, () => (fired += 1))).toBe(false);
    expect(fired).toBe(0);
    expect(runHaptic(false, () => (fired += 1))).toBe(true);
    expect(fired).toBe(1);
  });

  it("makes a press bounce stay at full size", () => {
    expect(pressScale({ pressed: true, reduceMotion: true, scaleTo: 0.96 })).toBe(1);
    expect(pressScale({ pressed: true, reduceMotion: false, scaleTo: 0.96 })).toBe(0.96);
    expect(pressScale({ pressed: false, reduceMotion: false, scaleTo: 0.96 })).toBe(1);
  });

  it("makes a spring jump to its target", () => {
    expect(springTarget(120, true)).toEqual({ value: 120, animated: false });
    expect(springTarget(120, false)).toEqual({ value: 120, animated: true });
  });

  it("shows a counting number's final value at once", () => {
    expect(countUpValue({ from: 1200, to: 1235, elapsedMs: 0, durationMs: 900, reduceMotion: true })).toBe(1235);
  });

  it("counts from the start to the end over its duration", () => {
    const at = (elapsedMs: number) =>
      countUpValue({ from: 1200, to: 1240, elapsedMs, durationMs: 1000, reduceMotion: false });
    expect(at(0)).toBe(1200);
    expect(at(500)).toBeGreaterThan(1220); // eased: more than half way by half time
    expect(at(500)).toBeLessThan(1240);
    expect(at(1000)).toBe(1240);
    expect(at(5000)).toBe(1240);
  });

  it("counts down as well as up", () => {
    expect(countUpValue({ from: 1240, to: 1200, elapsedMs: 1000, durationMs: 1000, reduceMotion: false })).toBe(1200);
    expect(countUpValue({ from: 1240, to: 1200, elapsedMs: 100, durationMs: 1000, reduceMotion: false })).toBeLessThan(1240);
  });

  it("picks a start close below the end when none is given", () => {
    expect(countUpFrom(1235)).toBeLessThan(1235);
    expect(countUpFrom(1235)).toBeGreaterThan(1100);
    expect(countUpFrom(0)).toBe(0);
  });

  it("gives an entrance no delay, so content shows at once", () => {
    expect(entranceDelayMs(3, true)).toBe(0);
    expect(entranceDelayMs(3, false)).toBeGreaterThan(0);
    expect(entranceDelayMs(0, false)).toBe(0);
    expect(entranceDelayMs(40, false)).toBeLessThanOrEqual(400);
  });
});

describe("pulseOpacity", () => {
  it("dims and brightens the LIVE dot", () => {
    expect(pulseOpacity(false)).toEqual({ from: 1, to: 0.25, animated: true });
  });

  it("holds the dot still with Reduce Motion", () => {
    expect(pulseOpacity(true)).toEqual({ from: 1, to: 1, animated: false });
  });
});

describe("countUpStart", () => {
  it("shows the start first, so the end and anything waiting on it don't flash before the count", () => {
    expect(countUpStart({ to: 1023, from: 1011, reduceMotion: false })).toBe(1011);
  });

  it("starts a few percent below the end when the screen gives no start", () => {
    expect(countUpStart({ to: 1000, reduceMotion: false })).toBe(countUpFrom(1000));
  });

  it("shows the end at once with Reduce Motion", () => {
    expect(countUpStart({ to: 1023, from: 1011, reduceMotion: true })).toBe(1023);
  });

  it("shows nothing while there is no number", () => {
    expect(countUpStart({ to: null, reduceMotion: false })).toBeNull();
  });
});
