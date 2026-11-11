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

/** Where the camera stands and what it looks at, in world units. */
export type CameraPose = { position: Vec3; target: Vec3 };

function mix(from: Vec3, to: Vec3, amount: number): Vec3 {
  return [
    from[0] + (to[0] - from[0]) * amount,
    from[1] + (to[1] - from[1]) * amount,
    from[2] + (to[2] - from[2]) * amount,
  ];
}

/**
 * The camera pose at position `track` along `poses` (one per scene), blended linearly between
 * neighbours. `distance` then moves the camera along its line of sight: 1 keeps it in place,
 * 2 puts it twice as far from its target.
 */
export function poseAt(track: number, poses: readonly CameraPose[], distance: number): CameraPose {
  const last = poses.length - 1;
  const position = Math.min(last, Math.max(0, track));
  const from = poses[Math.floor(position)];
  const to = poses[Math.ceil(position)];
  if (!from || !to) return { position: [0, 0, 0], target: [0, 0, 0] };

  const amount = position - Math.floor(position);
  const target = mix(from.target, to.target, amount);
  return { position: mix(target, mix(from.position, to.position, amount), distance), target };
}

/**
 * How far the camera backs off, as a multiple of its distance, on a viewport narrower than the
 * `designAspect` (width / height) the scenes are framed for. Never more than `max`.
 */
export function pullBack(aspect: number, options: { designAspect: number; max: number }): number {
  // A canvas with no size yet has no aspect (0, or NaN from 0 / 0).
  if (!(aspect > 0)) return options.max;
  return Math.min(options.max, Math.max(1, options.designAspect / aspect));
}
