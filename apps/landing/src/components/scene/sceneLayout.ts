import type { CameraPose } from "@/lib/sceneCamera";

/**
 * Where things are in the 3D Pitch scene, in metres. The Pitch lies flat on the ground, centred on
 * the origin, with its length along x and its width along z; y is up.
 */

/** The rotation that lays a plane, ring or circle flat on the ground. */
export const FLAT: [x: number, y: number, z: number] = [-Math.PI / 2, 0, 0];

/** A 5v5 Pitch. */
export const PITCH = { length: 40, width: 24, apron: 3 } as const;

/** The four floodlight masts, just outside the corners. */
export const MAST = { height: 15, x: PITCH.length / 2 + 2.5, z: PITCH.width / 2 + 2.5 } as const;

export const GOAL = { width: 3, height: 2, depth: 1 } as const;

/** Five a side: a keeper and four outfield players per Team, mirrored across the halfway line. */
export const HOME_SPOTS: readonly (readonly [x: number, z: number])[] = [
  [-18.5, 0],
  [-11, -6],
  [-10, 6.5],
  [-4.5, -2.5],
  [-2.2, 4],
];

/** The Slot timeline floats above the far touchline. */
export const TIMELINE = { z: -PITCH.width / 2 - 1.5, y: 3.6, slots: 6, slotWidth: 4.4, slotHeight: 2, gap: 0.6, selected: 3 } as const;

/** The standings board stands behind the right-hand goal, facing the Pitch. */
export const BOARD = { x: PITCH.length / 2 + 6, rows: 5, rowWidth: 11, rowHeight: 1.15, gap: 0.4, base: 1.6 } as const;

/** Other Teams on the map around the Pitch, as [x, z]. The first is the recommended opponent. */
export const MAP_PINS: readonly (readonly [x: number, z: number])[] = [
  [58, -26],
  [-72, -34],
  [-44, 40],
  [96, 28],
  [18, 62],
  [-104, 14],
];

/** One camera pose per scene, in scroll order, framed for a 16:10 viewport. */
export const CAMERA_POSES: readonly CameraPose[] = [
  // Kickoff: a wide shot from the stand, both Teams lined up.
  { position: [-6, 13, 46], target: [0, 4, 0] },
  // Find opponents: high above the district, the Pitch a bright rectangle among other Teams.
  { position: [0, 185, 70], target: [0, 0, -4] },
  // Book a Pitch: along the touchline, the Slot timeline across the frame.
  { position: [-5, 5, 23], target: [0, 3, -12] },
  // Play and verify: low by the centre circle, three confirmations above the ball.
  { position: [9, 2.6, 13], target: [0, 3, 0] },
  // Elo updates: from the centre spot towards the standings board.
  { position: [-2, 3.4, 9], target: [BOARD.x, 4.6, 0] },
];
