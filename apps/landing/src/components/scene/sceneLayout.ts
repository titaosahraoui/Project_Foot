import type { Shot } from "@/lib/sceneCamera";

/**
 * Where the camera goes and where the props hang, in metres. The Pitch lies flat on the ground,
 * centred on the origin, with its length along x and its width along z; y is up. The home Team
 * attacks towards +x and the camera works from the +z side.
 */

/** The rotation that lays a plane, ring or circle flat on the ground. */
export const FLAT: [x: number, y: number, z: number] = [-Math.PI / 2, 0, 0];

/** Places along the camera's track. The hero is 0; the loop's steps follow. */
export const STEP = { hero: 0, publish: 1, opponents: 2, book: 3, verify: 4, elo: 5 } as const;

/** The two big screens hang under the roof behind the goals. */
export const SCREEN = { x: 68, y: 25.4, width: 23, height: 9.6 } as const;

/** The Slots float over the far half: `z` and `y` of the lowest row. */
export const TIMELINE = { z: -20, y: 5.6, width: 5.6, height: 2.8, gap: 0.9 } as const;

/** The three confirmations hang in front of the goal the shot goes into. */
export const CONFIRMATIONS = { x: 50.5, y: 4.3, z: 0.4, spacing: 1.75 } as const;

/** One shot per stop, in scroll order. */
export const SHOTS: readonly [Shot, ...Shot[]] = [
  // Hero: from the near stand, the whole ground and the match being played in it.
  { position: [-36, 11.5, 48], target: [6, 7.4, -9], follow: [0.12, 0.05], aim: [0.35, 0.1], fov: 44 },
  // Publish availability: on the grass beside the ball.
  { position: [-7.5, 1.75, 9.5], target: [2, 1.15, -2], follow: [1, 1], aim: [1, 1], fov: 38 },
  // Get opponents: the tactical camera, both Teams' shapes laid out.
  { position: [-6, 44, 47], target: [0, 0, -5], follow: [0.4, 0.05], aim: [0.4, 0.05], fov: 48 },
  // Book a Pitch: from the near touchline, the Slots hanging over the far side.
  { position: [-3, 3.2, 31.5], target: [0, 5.4, -20], follow: [0.6, 0], aim: [0.6, 0.05], fov: 38 },
  // Verify the result: behind the edge of the area for the goal.
  { position: [34.5, 1.9, 13], target: [48.5, 2.3, -0.5], follow: [0, 0], aim: [0.02, 0.1], fov: 42 },
  // Elo updates: the Team celebrating under the big screen.
  { position: [30.5, 1.7, 20], target: [57, 8.6, 6.5], follow: [0, 0], aim: [0, 0], fov: 54 },
];
