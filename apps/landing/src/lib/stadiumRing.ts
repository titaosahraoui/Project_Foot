import { PITCH } from "./match/pitch";

/**
 * The outline of the stadium: the Pitch's rectangle with rounded corners, drawn at any distance from
 * the touchline. Every row of seats, wall and roof edge is this one curve at a different offset, so
 * they are all parallel.
 */
const CORNER = 8;
const STRAIGHT_X = PITCH.length - CORNER * 2;
const STRAIGHT_Z = PITCH.width - CORNER * 2;

export type RingPoint = {
  x: number;
  z: number;
  /** Unit vector pointing away from the Pitch. */
  nx: number;
  nz: number;
};

/** Length of the ring `offset` metres outside the touchline. */
export function ringLength(offset: number): number {
  return 2 * STRAIGHT_X + 2 * STRAIGHT_Z + 2 * Math.PI * (CORNER + offset);
}

/**
 * The point at `share` (0 to 1) of the way round the ring at `offset`. It starts at the end of the
 * right-hand touchline corner on the +x side and goes round through +z, -x and -z.
 */
export function ringPoint(share: number, offset: number): RingPoint {
  const arc = ((CORNER + offset) * Math.PI) / 2;
  const edges = [
    STRAIGHT_Z,
    arc,
    STRAIGHT_X,
    arc,
    STRAIGHT_Z,
    arc,
    STRAIGHT_X,
    arc,
  ];
  let along = (((share % 1) + 1) % 1) * ringLength(offset);
  let edge = 0;
  while (edge < 7 && along > edges[edge]!) {
    along -= edges[edge]!;
    edge += 1;
  }
  // The four sides, each a quarter turn on from the last: +x, +z, -x, -z.
  const side = Math.floor(edge / 2);
  const angle = (side * Math.PI) / 2;
  const cos = Math.round(Math.cos(angle));
  const sin = Math.round(Math.sin(angle));
  const straight = side % 2 === 0 ? STRAIGHT_Z : STRAIGHT_X;
  const reach = side % 2 === 0 ? PITCH.halfLength : PITCH.halfWidth;

  // In the side's own frame: `out` away from the Pitch, `on` along the edge.
  let out = reach + offset;
  let on = along - straight / 2;
  let nOut = 1;
  let nOn = 0;
  if (edge % 2 === 1) {
    const turned = along / (CORNER + offset);
    nOut = Math.cos(turned);
    nOn = Math.sin(turned);
    out = reach - CORNER + (CORNER + offset) * nOut;
    on = straight / 2 + (CORNER + offset) * nOn;
  }
  return {
    x: cos * out - sin * on,
    z: sin * out + cos * on,
    nx: cos * nOut - sin * nOn,
    nz: sin * nOut + cos * nOn,
  };
}

/** One bank of seats: `rows` steps, the first `offset` metres from the touchline at height `base`. */
export type Tier = {
  rows: number;
  offset: number;
  base: number;
  depth: number;
  rise: number;
};

export const TIERS: readonly [lower: Tier, upper: Tier] = [
  { rows: 21, offset: 7.8, base: 1.15, depth: 0.84, rise: 0.4 },
  { rows: 23, offset: 25, base: 13.4, depth: 0.82, rise: 0.6 },
];

export const SEAT = {
  pitch: 0.56,
  /** Seats between two aisles, and the width of an aisle in seats. */
  block: 24,
  aisle: 2.4,
} as const;

export type Seat = RingPoint & {
  y: number;
  /** 0 in the front row, 1 at the back. */ depth: number;
};

/** Small repeatable random numbers, so the same crowd turns up on every visit. */
export function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Every seat in a tier, aisles left out. */
export function seatsIn(tier: Tier): Seat[] {
  const seats: Seat[] = [];
  for (let row = 0; row < tier.rows; row += 1) {
    const offset = tier.offset + (row + 0.42) * tier.depth;
    const length = ringLength(offset);
    // Aisles run straight up the stand: the same number of blocks in every row.
    const blocks = Math.round(
      ringLength(tier.offset) / ((SEAT.block + SEAT.aisle) * SEAT.pitch),
    );
    const block = length / blocks;
    const usable = block - SEAT.aisle * SEAT.pitch;
    const count = Math.floor(usable / SEAT.pitch);
    for (let index = 0; index < blocks; index += 1) {
      for (let seat = 0; seat < count; seat += 1) {
        const along = index * block + (seat + 0.5) * (usable / count);
        seats.push({
          ...ringPoint(along / length, offset),
          y: tier.base + (row + 1) * tier.rise,
          depth: row / (tier.rows - 1),
        });
      }
    }
  }
  return seats;
}
