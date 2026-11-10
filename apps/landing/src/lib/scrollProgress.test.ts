import { describe, expect, it } from "vitest";
import {
  navStep,
  nearestToCentre,
  parallaxShift,
  pinProgress,
  sceneAt,
  viewProgress,
} from "./scrollProgress";

describe("pinProgress", () => {
  // A pinned section 5 viewports tall starting 1000px down the page, on an 800px-high viewport:
  // its stage stays pinned for 4000 - 800 = 3200px of scrolling.
  const box = { top: 1000, height: 4000 };
  const at = (scrollY: number) => pinProgress(box, { scrollY, viewportHeight: 800 });

  it("is 0 until the section reaches the top of the viewport", () => {
    expect(at(0)).toBe(0);
    expect(at(1000)).toBe(0);
  });

  it("grows linearly while the stage is pinned", () => {
    expect(at(1800)).toBe(0.25);
    expect(at(2600)).toBe(0.5);
  });

  it("is 1 once the section's end reaches the bottom of the viewport, and stays there", () => {
    expect(at(4200)).toBe(1);
    expect(at(9000)).toBe(1);
  });

  it("jumps from 0 to 1 for a section no taller than the viewport, which never pins", () => {
    const short = { top: 1000, height: 600 };
    expect(pinProgress(short, { scrollY: 999, viewportHeight: 800 })).toBe(0);
    expect(pinProgress(short, { scrollY: 1000, viewportHeight: 800 })).toBe(1);
  });
});

describe("sceneAt", () => {
  it("splits progress into equal scenes", () => {
    expect(sceneAt(0, 5)).toBe(0);
    expect(sceneAt(0.19, 5)).toBe(0);
    expect(sceneAt(0.2, 5)).toBe(1);
    expect(sceneAt(0.5, 5)).toBe(2);
    expect(sceneAt(0.99, 5)).toBe(4);
  });

  it("keeps the last scene at full progress", () => {
    expect(sceneAt(1, 5)).toBe(4);
  });

  it("returns 0 when there are no scenes", () => {
    expect(sceneAt(0.5, 0)).toBe(0);
  });
});

describe("viewProgress", () => {
  // A 400px-tall element 2000px down the page, on an 800px-high viewport.
  const box = { top: 2000, height: 400 };
  const at = (scrollY: number) => viewProgress(box, { scrollY, viewportHeight: 800 });

  it("is 0 while the element is still below the viewport", () => {
    expect(at(0)).toBe(0);
    expect(at(1200)).toBe(0);
  });

  it("is 0.5 when the element is centred in the viewport", () => {
    expect(at(1800)).toBe(0.5);
  });

  it("is 1 once the element has left through the top", () => {
    expect(at(2400)).toBe(1);
    expect(at(5000)).toBe(1);
  });
});

describe("parallaxShift", () => {
  it("does not move an element that is centred in the viewport", () => {
    expect(parallaxShift(0.5, 120)).toBe(0);
  });

  it("starts half the depth lower and ends half the depth higher", () => {
    expect(parallaxShift(0, 120)).toBe(60);
    expect(parallaxShift(1, 120)).toBe(-60);
  });

  it("moves the other way for a negative depth", () => {
    expect(parallaxShift(0, -80)).toBe(-40);
  });
});

describe("nearestToCentre", () => {
  const boxes = [
    { top: 1000, height: 400 },
    { top: 1700, height: 400 },
    { top: 2400, height: 400 },
  ];
  const at = (scrollY: number) => nearestToCentre(boxes, { scrollY, viewportHeight: 800 });

  it("picks the element whose centre is closest to the centre of the viewport", () => {
    expect(at(800)).toBe(0); // viewport centre 1200 = centre of the first
    expect(at(1500)).toBe(1); // viewport centre 1900 = centre of the second
    expect(at(2300)).toBe(2);
  });

  it("holds the first before the group and the last after it", () => {
    expect(at(0)).toBe(0);
    expect(at(9000)).toBe(2);
  });

  it("keeps the earlier element on an exact tie", () => {
    expect(at(1150)).toBe(0); // viewport centre 1550, midway between 1200 and 1900
  });

  it("returns 0 for an empty group", () => {
    expect(nearestToCentre([], { scrollY: 0, viewportHeight: 800 })).toBe(0);
  });
});

describe("navStep", () => {
  // A 64px nav that ignores scroll movement under 8px.
  const options = { topZone: 64, tolerance: 8 };
  const shown = (anchorY: number) => ({ hidden: false, anchorY });
  const hiddenAt = (anchorY: number) => ({ hidden: true, anchorY });
  /** Feeds a run of scroll positions through `navStep`, as successive frames would. */
  const scrollThrough = (state: { hidden: boolean; anchorY: number }, positions: number[]) =>
    positions.reduce((current, scrollY) => navStep(current, scrollY, options), state);

  it("hides when the visitor scrolls down past the top zone", () => {
    expect(navStep(shown(300), 340, options).hidden).toBe(true);
  });

  it("shows again when the visitor scrolls up", () => {
    expect(navStep(hiddenAt(900), 860, options).hidden).toBe(false);
  });

  it("always shows near the top of the page", () => {
    expect(navStep(hiddenAt(70), 60, options).hidden).toBe(false);
    expect(navStep(shown(0), 50, options).hidden).toBe(false);
  });

  it("keeps its state for movement within the tolerance", () => {
    expect(navStep(shown(300), 305, options).hidden).toBe(false);
    expect(navStep(hiddenAt(300), 295, options).hidden).toBe(true);
  });

  it("adds up a slow scroll: frames of 3px still hide the nav once they pass the tolerance", () => {
    expect(scrollThrough(shown(300), [303, 306]).hidden).toBe(false);
    expect(scrollThrough(shown(300), [303, 306, 309]).hidden).toBe(true);
  });

  it("brings the nav back on a slow scroll up", () => {
    expect(scrollThrough(hiddenAt(900), [897, 894, 891]).hidden).toBe(false);
  });

  it("measures a change of direction from where the visitor turned around", () => {
    // Down 40px (hides at 340), then up 5px: still hidden. Up 9px from 340: shown.
    expect(scrollThrough(shown(300), [340, 335]).hidden).toBe(true);
    expect(scrollThrough(shown(300), [340, 335, 331]).hidden).toBe(false);
  });
});
