import { describe, expect, it } from "vitest";
import { cameraTrack, poseAt, pullBack, sceneWeight, type CameraPose } from "./sceneCamera";

describe("cameraTrack", () => {
  // Five scenes; the camera spends 40% of a scene's scroll length moving between two scenes,
  // centred on the boundary, and holds still for the rest.
  const at = (progress: number) => cameraTrack(progress, 5, 0.4);

  it("holds on a scene while the scroll is inside it", () => {
    expect(at(0)).toBe(0);
    expect(at(0.1)).toBe(0); // middle of scene 1
    expect(at(0.3)).toBe(1); // middle of scene 2
    expect(at(0.9)).toBe(4); // middle of scene 5
  });

  it("is halfway between two scenes exactly on their boundary", () => {
    expect(at(0.2)).toBeCloseTo(0.5, 10);
    expect(at(0.6)).toBeCloseTo(2.5, 10);
  });

  it("starts and ends each move where the hold stops", () => {
    // The move around the 0.2 boundary covers 0.16 to 0.24 of the scroll.
    expect(at(0.16)).toBeCloseTo(0, 10);
    expect(at(0.24)).toBeCloseTo(1, 10);
  });

  it("eases the move: slow at both ends", () => {
    // A quarter of the way through the move, smoothstep gives 3(¼)² - 2(¼)³ = 0.15625.
    expect(at(0.18)).toBeCloseTo(0.15625, 10);
    expect(at(0.22)).toBeCloseTo(0.84375, 10);
  });

  it("stays on the first and last scene outside the scroll range", () => {
    expect(at(-1)).toBe(0);
    expect(at(1)).toBe(4);
    expect(at(2)).toBe(4);
  });

  it("returns 0 when there are no scenes", () => {
    expect(cameraTrack(0.5, 0, 0.4)).toBe(0);
  });
});

describe("sceneWeight", () => {
  it("is 1 on the scene, 0 a whole scene away, and linear in between", () => {
    expect(sceneWeight(2, 2)).toBe(1);
    expect(sceneWeight(2.25, 2)).toBe(0.75);
    expect(sceneWeight(2.25, 3)).toBe(0.25);
    expect(sceneWeight(2, 3)).toBe(0);
    expect(sceneWeight(0, 4)).toBe(0);
  });
});

describe("poseAt", () => {
  const poses: CameraPose[] = [
    { position: [0, 10, 20], target: [0, 0, 0] },
    { position: [10, 30, 0], target: [4, 0, -2] },
    { position: [-6, 2, 8], target: [0, 1, 0] },
  ];

  it("is the scene's own pose while the camera holds on it", () => {
    expect(poseAt(1, poses, 1)).toEqual(poses[1]);
  });

  it("blends two poses while the camera moves between them", () => {
    expect(poseAt(0.5, poses, 1)).toEqual({ position: [5, 20, 10], target: [2, 0, -1] });
  });

  it("holds the first and last pose outside the track", () => {
    expect(poseAt(-3, poses, 1)).toEqual(poses[0]);
    expect(poseAt(9, poses, 1)).toEqual(poses[2]);
  });

  it("pulls the camera back from its target, so a narrow screen still frames the Pitch", () => {
    // Twice as far from the target [4, 0, -2]: [4 + 2×6, 0 + 2×30, -2 + 2×2].
    expect(poseAt(1, poses, 2)).toEqual({ position: [16, 60, 2], target: [4, 0, -2] });
  });
});

describe("pullBack", () => {
  // The scenes are framed for a 16:10 viewport and the camera never backs off more than 1.8 times.
  const at = (aspect: number) => pullBack(aspect, { designAspect: 1.6, max: 1.8 });

  it("leaves the camera alone on a viewport at least as wide as the design", () => {
    expect(at(1.6)).toBe(1);
    expect(at(2.4)).toBe(1);
  });

  it("backs off in proportion on a narrower viewport", () => {
    expect(at(1.28)).toBeCloseTo(1.25, 10);
  });

  it("stops at the maximum on a phone held upright", () => {
    expect(at(0.5)).toBe(1.8);
  });

  it("backs off fully for a canvas that has no size yet", () => {
    expect(at(0)).toBe(1.8);
    expect(at(Number.NaN)).toBe(1.8);
  });
});
