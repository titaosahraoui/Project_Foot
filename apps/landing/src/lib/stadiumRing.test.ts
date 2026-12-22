import { describe, expect, it } from "vitest";
import { PITCH } from "./match/pitch";
import { random, ringLength, ringPoint, seatsIn, TIERS } from "./stadiumRing";

describe("ringPoint", () => {
  it("runs along the touchlines and goal lines at the offset asked for", () => {
    let furthest = { x: 0, z: 0 };
    for (let share = 0; share < 1; share += 0.001) {
      const { x, z } = ringPoint(share, 10);
      furthest = {
        x: Math.max(furthest.x, Math.abs(x)),
        z: Math.max(furthest.z, Math.abs(z)),
      };
    }
    expect(furthest.x).toBeCloseTo(PITCH.halfLength + 10, 5);
    expect(furthest.z).toBeCloseTo(PITCH.halfWidth + 10, 5);
  });

  it("is one closed curve, evenly spaced all the way round", () => {
    const steps = 400;
    const step = ringLength(20) / steps;
    for (let index = 0; index < steps; index += 1) {
      const a = ringPoint(index / steps, 20);
      const b = ringPoint((index + 1) / steps, 20);
      const distance = Math.hypot(b.x - a.x, b.z - a.z);
      expect(distance).toBeGreaterThan(step * 0.98);
      expect(distance).toBeLessThan(step * 1.001);
    }
  });

  it("points outwards with a unit normal, so a further ring is the same curve pushed out", () => {
    for (const share of [0, 0.13, 0.31, 0.5, 0.77, 0.94]) {
      const { x, z, nx, nz } = ringPoint(share, 5);
      expect(Math.hypot(nx, nz)).toBeCloseTo(1, 10);
      expect(x * nx + z * nz).toBeGreaterThan(0);
    }
  });
});

describe("seatsIn", () => {
  const [lower, upper] = TIERS;

  it("fills a big ground: tens of thousands of seats across both tiers", () => {
    const total = seatsIn(lower).length + seatsIn(upper).length;
    expect(total).toBeGreaterThan(25_000);
    expect(total).toBeLessThan(45_000);
  });

  it("keeps every seat off the Pitch and each row above the one in front", () => {
    const seats = seatsIn(lower);
    expect(
      seats.every(
        ({ x, z }) =>
          Math.abs(x) > PITCH.halfLength || Math.abs(z) > PITCH.halfWidth,
      ),
    ).toBe(true);
    expect(seats[seats.length - 1]!.y).toBeGreaterThan(seats[0]!.y + 7);
  });

  it("starts the upper tier above the heads of the lower one", () => {
    const top = lower.base + (lower.rows + 1) * lower.rise;
    expect(upper.base).toBeGreaterThan(top + 2);
  });
});

describe("random", () => {
  it("gives the same numbers for the same seed, between 0 and 1", () => {
    const a = random(7);
    const b = random(7);
    const values = Array.from({ length: 50 }, a);
    expect(Array.from({ length: 50 }, b)).toEqual(values);
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
  });
});
