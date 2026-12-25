import { describe, expect, it } from "vitest";
import { elapsedPart, landingPieces, promotionTimeline } from "./promotion-timeline";

describe("landingPieces", () => {
  it("lands the one new panel of a Division up", () => {
    expect(landingPieces({ from: 3, to: 4 })).toEqual([2]);
    expect(landingPieces({ from: 1, to: 2 })).toEqual([0]);
    expect(landingPieces({ from: 5, to: 6 })).toEqual([4]);
  });

  it("lands two panels, in order, for two Divisions up", () => {
    expect(landingPieces({ from: 3, to: 5 })).toEqual([2, 3]);
  });

  it("lands the pentagon, then each panel, for a first Division", () => {
    expect(landingPieces({ from: null, to: 4 })).toEqual(["pentagon", 0, 1, 2]);
    expect(landingPieces({ from: null, to: 1 })).toEqual(["pentagon"]);
  });
});

describe("promotionTimeline", () => {
  it("shows Continue about 1.4 seconds in for one Division up", () => {
    const line = promotionTimeline({ from: 3, to: 4 });
    expect(line.lands).toEqual([900]);
    expect(line.continueAt).toBe(1400);
  });

  it("settles about a second after Continue", () => {
    const line = promotionTimeline({ from: 3, to: 4 });
    expect(line.end - line.continueAt).toBeGreaterThanOrEqual(800);
    expect(line.end - line.continueAt).toBeLessThanOrEqual(1200);
  });

  it("lands several pieces 0.17 seconds apart, and the words wait for the last", () => {
    const line = promotionTimeline({ from: null, to: 4 });
    expect(line.lands).toEqual([900, 1070, 1240, 1410]);
    expect(line.landed).toBe(1410);
    expect(line.words).toBeGreaterThan(line.landed);
    expect(line.continueAt).toBe(1910);
  });
});

describe("elapsedPart", () => {
  it("goes from 0 to 1 over its time and stays there", () => {
    expect(elapsedPart(50, 100, 200)).toBe(0);
    expect(elapsedPart(150, 100, 200)).toBe(0.5);
    expect(elapsedPart(900, 100, 200)).toBe(1);
  });
});
