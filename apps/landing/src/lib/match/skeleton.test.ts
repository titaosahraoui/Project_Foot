import { describe, expect, it } from "vitest";
import {
  blendClip,
  bonePosition,
  createPose,
  gaitsAt,
  writeBones,
  type Clip,
  type Rig,
} from "./skeleton";

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const STILL = { yaw: 0, neck: -1, head: -1 };

/** A pelvis 1 m up with one bone 1 m in front of it. */
const rig: Rig = {
  names: ["Pelvis", "Tip"],
  parents: [-1, 0],
  offsets: new Float32Array([0, 1, 0, 0, 0, 1]),
  inverseBinds: new Float32Array([...IDENTITY, ...IDENTITY]),
};

/** Two frames, one second apart: the pelvis turns a quarter to its left and rises half a metre. */
const quarter = Math.SQRT1_2;
const clip: Clip = {
  frames: 2,
  fps: 1,
  loops: false,
  rotations: new Float32Array([
    0,
    0,
    0,
    1,
    0,
    0,
    0,
    1,
    0,
    quarter,
    0,
    quarter,
    0,
    0,
    0,
    1,
  ]),
  hips: new Float32Array([0, 1, 0, 0, 1.5, 0]),
  stride: 0,
  leftForward: 0,
};

function tipAt(time: number, heading = 0): number[] {
  const pose = createPose(2);
  blendClip(pose, clip, time, 1);
  writeBones(
    rig,
    pose,
    { x: 10, y: 0, z: 5, heading, lean: 0 },
    STILL,
    new Float32Array(24),
    0,
  );
  return bonePosition(1).map((value) => Math.round(value * 1000) / 1000);
}

describe("posing the rig", () => {
  it("places bones through their parents and the person's place in the world", () => {
    expect(tipAt(0)).toEqual([10, 1, 6]);
  });

  it("turns the whole person by their heading", () => {
    expect(tipAt(0, Math.PI / 2)).toEqual([11, 1, 5]);
  });

  it("plays the clip: the end frame holds after a clip that does not loop", () => {
    expect(tipAt(1)).toEqual([11, 1.5, 5]);
    expect(tipAt(9)).toEqual([11, 1.5, 5]);
  });

  it("blends between frames", () => {
    const [x, y, z] = tipAt(0.5);
    expect(y).toBeCloseTo(1.25, 3);
    expect(x! - 10).toBeCloseTo(quarter, 2);
    expect(z! - 5).toBeCloseTo(quarter, 2);
  });

  it("writes matrices that move a rest-pose vertex with its bone", () => {
    const pose = createPose(2);
    blendClip(pose, clip, 0, 1);
    const out = new Float32Array(24);
    writeBones(
      rig,
      pose,
      { x: 10, y: 0, z: 5, heading: Math.PI / 2, lean: 0 },
      STILL,
      out,
      0,
    );
    // The point (0, 0, 2) in the pelvis's space is 2 m the way the person faces.
    const point = [0, 1, 2].map(
      (row) => out[row * 4 + 2]! * 2 + out[row * 4 + 3]!,
    );
    expect(point[0]).toBeCloseTo(12, 5);
    expect(point[1]).toBeCloseTo(1, 5);
    expect(point[2]).toBeCloseTo(5, 5);
  });
});

describe("masks", () => {
  it("leaves the bones a clip does not own as they were", () => {
    const pose = createPose(2);
    blendClip(pose, clip, 0, 1);
    blendClip(pose, clip, 1, 1, new Float32Array([0, 1]));
    expect([...pose.rotations.slice(0, 4)]).toEqual([0, 0, 0, 1]);
    expect(pose.hips[1]).toBe(1);
  });
});

describe("gaitsAt", () => {
  const gaits = [0, 1.4, 3, 6].map((speed) => ({ clip, speed }));

  it("mixes the gaits either side of the speed", () => {
    const { slow, fast, mix } = gaitsAt(gaits, 2.2);
    expect([slow.speed, fast.speed]).toEqual([1.4, 3]);
    expect(mix).toBeCloseTo(0.5, 10);
  });

  it("uses the fastest gait alone above its speed", () => {
    expect(gaitsAt(gaits, 9)).toMatchObject({ slow: { speed: 6 }, mix: 0 });
  });
});
