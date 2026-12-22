/**
 * Blends motion-capture clips into the bones of one person. Pure number arrays, no three.js: the
 * scene loads the rig and clips once, then calls this for every player on every frame.
 *
 * Rotations are quaternions relative to the parent bone; bone 0 is the pelvis, which also moves.
 * Typed arrays are indexed with `!`: every index below is inside the arrays built with the rig.
 */
export type Rig = {
  names: readonly string[];
  /** Index of each bone's parent, -1 for the pelvis. Parents come before their children. */
  parents: readonly number[];
  /** Each bone's joint, relative to its parent (3 per bone). */
  offsets: Float32Array;
  /** Moves a vertex from the rest pose into the bone's own space (16 per bone, column-major). */
  inverseBinds: Float32Array;
};

export type Clip = {
  frames: number;
  fps: number;
  loops: boolean;
  /** 4 per bone per frame. */
  rotations: Float32Array;
  /** Pelvis position, 3 per frame. */
  hips: Float32Array;
  /** Ground covered in one cycle at the clip's own speed, in metres. 0 for a clip on the spot. */
  stride: number;
  /** Where in the cycle the left foot is furthest forward, 0 to 1: lines gaits up for blending. */
  leftForward: number;
};

export type Pose = { rotations: Float32Array; hips: Float32Array };

export function createPose(bones: number): Pose {
  return { rotations: new Float32Array(bones * 4), hips: new Float32Array(3) };
}

/** Normalised linear blend from quaternion `a` towards `b`, written to `out`. */
function mixQuaternion(
  out: Float32Array,
  o: number,
  a: Float32Array,
  i: number,
  b: Float32Array,
  j: number,
  w: number,
): void {
  const dot =
    a[i]! * b[j]! +
    a[i + 1]! * b[j + 1]! +
    a[i + 2]! * b[j + 2]! +
    a[i + 3]! * b[j + 3]!;
  const sign = dot < 0 ? -w : w;
  const keep = 1 - w;
  const x = a[i]! * keep + b[j]! * sign;
  const y = a[i + 1]! * keep + b[j + 1]! * sign;
  const z = a[i + 2]! * keep + b[j + 2]! * sign;
  const s = a[i + 3]! * keep + b[j + 3]! * sign;
  const length = Math.hypot(x, y, z, s) || 1;
  out[o] = x / length;
  out[o + 1] = y / length;
  out[o + 2] = z / length;
  out[o + 3] = s / length;
}

const between = new Float32Array(4);

/**
 * Blends `clip` at `time` seconds over `pose`. `weight` 1 replaces the pose, less mixes into it.
 * `mask` scales the weight per bone, for a clip that moves only the arms.
 */
export function blendClip(
  pose: Pose,
  clip: Clip,
  time: number,
  weight: number,
  mask?: Float32Array,
): void {
  if (weight <= 0) return;
  const last = clip.frames - 1;
  const at = clip.loops
    ? (((time * clip.fps) % last) + last) % last
    : Math.min(last, Math.max(0, time * clip.fps));
  const a = Math.floor(at);
  const b = Math.min(last, a + 1);
  const u = at - a;
  const bones = pose.rotations.length / 4;
  for (let bone = 0; bone < bones; bone += 1) {
    const w = mask ? weight * mask[bone]! : weight;
    if (w <= 0) continue;
    mixQuaternion(
      between,
      0,
      clip.rotations,
      (a * bones + bone) * 4,
      clip.rotations,
      (b * bones + bone) * 4,
      u,
    );
    mixQuaternion(
      pose.rotations,
      bone * 4,
      pose.rotations,
      bone * 4,
      between,
      0,
      w,
    );
  }
  const hipWeight = mask ? weight * mask[0]! : weight;
  for (let axis = 0; axis < 3; axis += 1) {
    const value =
      clip.hips[a * 3 + axis]! * (1 - u) + clip.hips[b * 3 + axis]! * u;
    pose.hips[axis] = pose.hips[axis]! * (1 - hipWeight) + value * hipWeight;
  }
}

/** Where a person stands: position on the ground, heading, and lean into a turn (both in radians). */
export type Stance = {
  x: number;
  y: number;
  z: number;
  heading: number;
  lean: number;
};

/** Extra turn of the head around the upright axis, shared between the neck and the head bone. */
export type Gaze = { yaw: number; neck: number; head: number };

function multiply(
  out: Float32Array,
  o: number,
  ax: number,
  ay: number,
  az: number,
  aw: number,
  b: Float32Array,
  j: number,
): void {
  const bx = b[j]!;
  const by = b[j + 1]!;
  const bz = b[j + 2]!;
  const bw = b[j + 3]!;
  out[o] = aw * bx + ax * bw + ay * bz - az * by;
  out[o + 1] = aw * by - ax * bz + ay * bw + az * bx;
  out[o + 2] = aw * bz + ax * by - ay * bx + az * bw;
  out[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
}

const worldRotations = new Float32Array(64 * 4);
const worldPositions = new Float32Array(64 * 3);

/** World position of `bone` after the last `writeBones` call. */
export function bonePosition(bone: number): [number, number, number] {
  return [
    worldPositions[bone * 3]!,
    worldPositions[bone * 3 + 1]!,
    worldPositions[bone * 3 + 2]!,
  ];
}

/**
 * Poses the rig in the world and writes one 3×4 matrix per bone (12 numbers, row by row) to `out`
 * from `start`: rest-pose vertex in, world position out.
 */
export function writeBones(
  rig: Rig,
  pose: Pose,
  stance: Stance,
  gaze: Gaze,
  out: Float32Array,
  start: number,
): void {
  const p = worldPositions;
  const q = worldRotations;
  // Heading around y, then lean around the direction faced (z).
  const hy = Math.sin(stance.heading / 2);
  const hw = Math.cos(stance.heading / 2);
  const lz = Math.sin(stance.lean / 2);
  const lw = Math.cos(stance.lean / 2);
  const rx = hy * lz;
  const ry = hy * lw;
  const rz = hw * lz;
  const rw = hw * lw;

  for (let bone = 0; bone < rig.parents.length; bone += 1) {
    const parent = rig.parents[bone]!;
    const source = parent < 0 ? pose.hips : rig.offsets;
    const s = parent < 0 ? 0 : bone * 3;
    const px = parent < 0 ? rx : q[parent * 4]!;
    const py = parent < 0 ? ry : q[parent * 4 + 1]!;
    const pz = parent < 0 ? rz : q[parent * 4 + 2]!;
    const pw = parent < 0 ? rw : q[parent * 4 + 3]!;
    const vx = source[s]!;
    const vy = source[s + 1]!;
    const vz = source[s + 2]!;
    // v + 2w(u × v) + 2(u × (u × v))
    const cx = 2 * (py * vz - pz * vy);
    const cy = 2 * (pz * vx - px * vz);
    const cz = 2 * (px * vy - py * vx);
    p[bone * 3] =
      (parent < 0 ? stance.x : p[parent * 3]!) +
      vx +
      pw * cx +
      (py * cz - pz * cy);
    p[bone * 3 + 1] =
      (parent < 0 ? stance.y : p[parent * 3 + 1]!) +
      vy +
      pw * cy +
      (pz * cx - px * cz);
    p[bone * 3 + 2] =
      (parent < 0 ? stance.z : p[parent * 3 + 2]!) +
      vz +
      pw * cz +
      (px * cy - py * cx);
    multiply(q, bone * 4, px, py, pz, pw, pose.rotations, bone * 4);

    if (gaze.yaw !== 0 && (bone === gaze.neck || bone === gaze.head)) {
      const half = gaze.yaw / 4;
      const x = q[bone * 4]!;
      const y = q[bone * 4 + 1]!;
      const z = q[bone * 4 + 2]!;
      const w = q[bone * 4 + 3]!;
      const gy = Math.sin(half);
      const gw = Math.cos(half);
      q[bone * 4] = gw * x + gy * z;
      q[bone * 4 + 1] = gw * y + gy * w;
      q[bone * 4 + 2] = gw * z - gy * x;
      q[bone * 4 + 3] = gw * w - gy * y;
    }

    const x = q[bone * 4]!;
    const y = q[bone * 4 + 1]!;
    const z = q[bone * 4 + 2]!;
    const w = q[bone * 4 + 3]!;
    const m = [
      1 - 2 * (y * y + z * z),
      2 * (x * y - z * w),
      2 * (x * z + y * w),
      p[bone * 3]!,
      2 * (x * y + z * w),
      1 - 2 * (x * x + z * z),
      2 * (y * z - x * w),
      p[bone * 3 + 1]!,
      2 * (x * z - y * w),
      2 * (y * z + x * w),
      1 - 2 * (x * x + y * y),
      p[bone * 3 + 2]!,
    ];
    const bind = bone * 16;
    for (let row = 0; row < 3; row += 1) {
      const a = m[row * 4]!;
      const b = m[row * 4 + 1]!;
      const c = m[row * 4 + 2]!;
      for (let column = 0; column < 4; column += 1) {
        out[start + bone * 12 + row * 4 + column] =
          a * rig.inverseBinds[bind + column * 4]! +
          b * rig.inverseBinds[bind + column * 4 + 1]! +
          c * rig.inverseBinds[bind + column * 4 + 2]! +
          (column === 3 ? m[row * 4 + 3]! : 0);
      }
    }
  }
}

/** The gaits, slowest first, with the speed each was captured at. */
export type Gait = { clip: Clip; speed: number };

/** The two gaits either side of `speed`, and how much of the faster one to use. */
export function gaitsAt(
  gaits: readonly Gait[],
  speed: number,
): { slow: Gait; fast: Gait; mix: number } {
  const top = gaits[gaits.length - 1]!;
  const index = gaits.findIndex((gait) => gait.speed > speed);
  if (index < 0) return { slow: top, fast: top, mix: 0 };
  const fast = gaits[index]!;
  const slow = gaits[Math.max(0, index - 1)]!;
  if (slow === fast) return { slow, fast, mix: 0 };
  return { slow, fast, mix: (speed - slow.speed) / (fast.speed - slow.speed) };
}
