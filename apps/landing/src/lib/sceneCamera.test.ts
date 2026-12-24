import { describe, expect, it } from "vitest";
import { cameraTrack, journeyPosition, lens, sceneWeight, shotAt, type Shot } from "./sceneCamera";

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

describe("shotAt", () => {
  const still = { follow: [0, 0], aim: [0, 0] } as const;
  const shots: [Shot, ...Shot[]] = [
    { position: [0, 10, 20], target: [0, 0, 0], fov: 30, ...still },
    { position: [10, 30, 0], target: [4, 0, -2], fov: 40, ...still },
    { position: [-8, 2, 9], target: [2, 1, 0], fov: 36, follow: [1, 0.5], aim: [0.5, 1] },
  ];
  const centre = { x: 0, z: 0 };

  it("is the scene's own shot while the camera holds on it", () => {
    expect(shotAt(1, shots, centre)).toEqual({ position: [10, 30, 0], target: [4, 0, -2], fov: 40 });
  });

  it("blends two shots, lens included, while the camera moves between them", () => {
    expect(shotAt(0.5, shots, centre)).toEqual({ position: [5, 20, 10], target: [2, 0, -1], fov: 35 });
  });

  it("follows the ball by the share each shot asks for, and never up or down", () => {
    expect(shotAt(2, shots, { x: 20, z: -10 })).toEqual({ position: [12, 2, 4], target: [12, 1, -10], fov: 36 });
    expect(shotAt(0, shots, { x: 20, z: -10 }).position).toEqual([0, 10, 20]);
  });

  it("holds the first and last shot outside the track", () => {
    expect(shotAt(-3, shots, centre).fov).toBe(30);
    expect(shotAt(9, shots, centre).fov).toBe(36);
  });
});

describe("lens", () => {
  const at = (aspect: number) => lens(34, aspect, { designAspect: 1.6, maxFov: 60 });

  it("leaves the shot alone on a screen at least as wide as the design", () => {
    expect(at(1.6)).toBe(34);
    expect(at(2.4)).toBe(34);
  });

  it("opens on a narrower screen so the shot keeps its width", () => {
    const width = (fov: number, aspect: number) => Math.tan((fov * Math.PI) / 360) * aspect;
    expect(width(at(1.2), 1.2)).toBeCloseTo(width(34, 1.6), 10);
  });

  it("stops at the maximum on a phone held upright", () => {
    expect(at(0.46)).toBe(60);
  });

  it("never narrows a shot that is already wider than the maximum", () => {
    expect(lens(70, 0.46, { designAspect: 1.6, maxFov: 60 })).toBe(70);
  });

  it("leaves the shot alone for a canvas that has no size yet", () => {
    expect(at(0)).toBe(34);
    expect(at(Number.NaN)).toBe(34);
  });
});

describe("journeyPosition", () => {
  const at = (hero: number, loop: number) => journeyPosition(hero, loop, 5, 0.4);

  it("runs from the hero at 0 to the last step at 5", () => {
    expect(at(0, 0)).toBe(0);
    expect(at(1, 0)).toBe(1);
    expect(at(1, 0.3)).toBe(2);
    expect(at(1, 1)).toBe(5);
  });

  it("moves without a jump as the loop pins", () => {
    expect(at(0.999, 0)).toBeCloseTo(1, 4);
    expect(at(1, 0.001)).toBeCloseTo(1, 4);
  });
});
