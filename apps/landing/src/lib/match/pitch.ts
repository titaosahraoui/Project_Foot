/**
 * The full-size Pitch the match is played on, in metres. It lies flat, centred on the origin: length
 * along x, width along z, y up. The home Team attacks towards +x.
 */
export const PITCH = {
  length: 105,
  width: 68,
  halfLength: 52.5,
  halfWidth: 34,
  centreCircle: 9.15,
  penaltySpot: 11,
  penaltyArea: { depth: 16.5, halfWidth: 20.16 },
  goalArea: { depth: 5.5, halfWidth: 9.16 },
} as const;

export const GOAL = {
  width: 7.32,
  height: 2.44,
  depth: 2.2,
  post: 0.06,
} as const;

export const BALL_RADIUS = 0.11;

/** A spot on the ground. */
export type Spot = { x: number; z: number };

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 0 at or below `from`, 1 at or above `to`, eased in between. */
export function ramp(value: number, from: number, to: number): number {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}
