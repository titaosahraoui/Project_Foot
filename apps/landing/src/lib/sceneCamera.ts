import { clamp01 } from "./scrollProgress";

/**
 * Scroll-to-camera maths for the 3D Pitch. Pure: the scene components measure the scroll and apply
 * the result, so none of this needs a browser or three.js.
 */

/**
 * Where the camera is along the scenes at scroll `progress`: a whole number while it holds on a
 * scene, a fraction while it moves to the next. Scenes split the scroll equally, as `sceneAt` does.
 * `travelShare` is the share of one scene's scroll length spent on each move, centred on the
 * boundary between two scenes; the move is eased so it starts and stops gently.
 */
export function cameraTrack(progress: number, count: number, travelShare: number): number {
  if (count <= 0) return 0;
  const position = clamp01(progress) * count;
  const boundary = Math.round(position);
  if (boundary <= 0 || boundary >= count) return Math.min(count - 1, Math.floor(position));

  const half = travelShare / 2;
  const moved = half > 0 ? clamp01((position - (boundary - half)) / (2 * half)) : position < boundary ? 0 : 1;
  return boundary - 1 + smoothstep(moved);
}

function smoothstep(value: number): number {
  return value * value * (3 - 2 * value);
}

/** How much of scene `index` shows at camera position `track`: 1 on it, 0 a whole scene away. */
export function sceneWeight(track: number, index: number): number {
  return Math.max(0, 1 - Math.abs(track - index));
}

export type Vec3 = readonly [x: number, y: number, z: number];

/** A camera set-up: where it stands, what it looks at, and how much of the play it follows. */
export type Shot = {
  position: Vec3;
  target: Vec3;
  /** Share of the ball's distance from the centre spot that the camera moves with, along x and z. */
  follow: readonly [x: number, z: number];
  /** The same for the point it looks at. */
  aim: readonly [x: number, z: number];
  /** Vertical field of view in degrees on a screen as wide as the shots are designed for. */
  fov: number;
};

/** What the camera should do this frame. */
export type CameraFrame = { position: Vec3; target: Vec3; fov: number };

type Focus = { x: number; z: number };

function mix(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

function mixVec(from: Vec3, to: Vec3, amount: number): Vec3 {
  return [mix(from[0], to[0], amount), mix(from[1], to[1], amount), mix(from[2], to[2], amount)];
}

function framed({ position, target, follow, aim, fov }: Shot, focus: Focus): CameraFrame {
  return {
    position: [position[0] + focus.x * follow[0], position[1], position[2] + focus.z * follow[1]],
    target: [target[0] + focus.x * aim[0], target[1], target[2] + focus.z * aim[1]],
    fov,
  };
}

/** The camera at position `track` along `shots`, following the ball at `focus`. */
export function shotAt(track: number, shots: readonly [Shot, ...Shot[]], focus: Focus): CameraFrame {
  const place = Math.min(shots.length - 1, Math.max(0, track));
  const from = framed(shots[Math.floor(place)] ?? shots[0], focus);
  const to = framed(shots[Math.ceil(place)] ?? shots[0], focus);
  const amount = place - Math.floor(place);
  return {
    position: mixVec(from.position, to.position, amount),
    target: mixVec(from.target, to.target, amount),
    fov: mix(from.fov, to.fov, amount),
  };
}

/**
 * The vertical field of view that keeps a shot's width on a screen narrower than `designAspect`
 * (width / height). It opens to `maxFov` at most: any wider and people at the edges stretch.
 */
export function lens(fov: number, aspect: number, options: { designAspect: number; maxFov: number }): number {
  // A canvas with no size yet has no aspect (0, or NaN from 0 / 0).
  if (!(aspect > 0) || aspect >= options.designAspect) return fov;
  const half = Math.atan((Math.tan((fov * Math.PI) / 360) * options.designAspect) / aspect);
  return Math.min(Math.max(fov, options.maxFov), (half * 360) / Math.PI);
}

/**
 * The visitor's place in the journey: 0 on the hero, 1 when the loop pins, then one unit per step.
 * `heroShare` is how far the hero has scrolled away and `loopProgress` how far through the loop.
 */
export function journeyPosition(heroShare: number, loopProgress: number, steps: number, travelShare: number): number {
  return smoothstep(clamp01(heroShare)) + cameraTrack(loopProgress, steps, travelShare);
}
