import { BALL_RADIUS, clamp, PITCH, ramp, type Spot } from "./pitch";
import { away, HOME } from "./people";

/**
 * The scripted football: two passages of play, each a set of runs and touches on a clock in seconds.
 *
 * `possession` loops for as long as a visitor stays. `attack` plays once and ends in the goal. Before
 * a passage's first touch the ball is on its way there from wherever it was, so the match can cut
 * from one passage to the other at any moment and it reads as a long pass.
 */
export type PassageName = "possession" | "attack";

/** A point on someone's run: be at (x, z) at `t`. */
type Key = readonly [t: number, x: number, z: number];

/** One player on the ball, from controlling it to passing or shooting. */
export type Touch = {
  person: number;
  receive: number;
  release: number;
  /** How high the pass or shot rises between feet, in metres. */
  loft: number;
  kick: "pass" | "shot";
};

export type Passage = {
  touches: readonly Touch[];
  runs: ReadonlyMap<number, readonly Key[]>;
  /** Seconds after which it starts again, for a passage that loops. */
  period: number | null;
};

/** How long the ball takes to reach the first touch of a passage. */
export const ENTRY = 2;

/** One touch per run, for the passing move: `person` receives at `from` and releases at `to`. */
function passingMove(
  period: number,
  moves: readonly (Omit<Touch, "kick"> & { from: Spot; to: Spot })[],
): Passage {
  return {
    period,
    touches: moves.map(({ person, receive, release, loft }) => ({
      person,
      receive,
      release,
      loft,
      kick: "pass",
    })),
    runs: new Map(
      moves.map(({ person, receive, release, from, to }) => [
        person,
        [
          [receive, from.x, from.z],
          [release, to.x, to.z],
        ],
      ]),
    ),
  };
}

const possession = passingMove(16.2, [
  {
    person: HOME.anchor,
    receive: 0,
    release: 1.5,
    loft: 0,
    from: { x: -13, z: -2 },
    to: { x: -9.5, z: 1.5 },
  },
  {
    person: HOME.rightMid,
    receive: 2.4,
    release: 3.9,
    loft: 0,
    from: { x: -4, z: 12 },
    to: { x: 1, z: 14.5 },
  },
  {
    person: HOME.rightBack,
    receive: 4.9,
    release: 6.2,
    loft: 1.6,
    from: { x: -10, z: 25 },
    to: { x: -5.5, z: 26 },
  },
  {
    person: HOME.leftCentreBack,
    receive: 7.9,
    release: 9.2,
    loft: 0,
    from: { x: -22, z: -6 },
    to: { x: -18, z: -8 },
  },
  {
    person: HOME.leftMid,
    receive: 10.2,
    release: 11.8,
    loft: 0,
    from: { x: -7, z: -14 },
    to: { x: -1, z: -12.5 },
  },
  {
    person: HOME.striker,
    receive: 12.8,
    release: 14.6,
    loft: 0,
    from: { x: 5, z: -3 },
    to: { x: 1.5, z: 0 },
  },
]);

/** The cut-back is struck here, and the shot crosses the line there. */
export const SHOT = {
  at: 6.95,
  flight: 0.46,
  target: { x: PITCH.halfLength + 1.5, y: 1.95, z: 2.75 },
} as const;

/** The moment the ball is in the net. */
export const GOAL_AT = SHOT.at + SHOT.flight;

/** The keeper leaves the ground just before the ball is struck: beaten, not asleep. */
export const DIVE_AT = SHOT.at - 0.12;

/** The scorer runs here, near the corner flag, and the Team follows. */
export const CELEBRATION: Spot = { x: 41, z: 15.5 };

const attack: Passage = {
  period: null,
  touches: [
    { person: HOME.leftMid, receive: 1.9, release: 3.4, loft: 0, kick: "pass" },
    { person: HOME.leftWing, receive: 4.3, release: 6, loft: 0, kick: "pass" },
    {
      person: HOME.striker,
      receive: SHOT.at,
      release: SHOT.at,
      loft: 0.35,
      kick: "shot",
    },
  ],
  runs: new Map<number, readonly Key[]>([
    [
      HOME.leftMid,
      [
        [1.9, 5, -13],
        [2.6, 9.5, -14],
        [3.4, 15, -15.2],
        [5, 24, -12],
        [7, 34, -9],
      ],
    ],
    [
      HOME.leftWing,
      [
        [1.5, 16, -23],
        [3, 25, -25.5],
        [4.3, 34, -25.5],
        [5.2, 40.4, -24],
        [6, 45, -20.8],
        [6.8, 47, -18],
      ],
    ],
    [
      HOME.striker,
      [
        [2, 17, 2],
        [4, 26, 3.4],
        [5.5, 33.5, 2.8],
        [SHOT.at, 40.2, -0.6],
        [7.6, 41.6, 0.8],
        [8.4, 43.4, 5],
        [9.4, 42.8, 11],
        [10.2, CELEBRATION.x, CELEBRATION.z],
      ],
    ],
    [
      HOME.rightWing,
      [
        [2, 17, 20],
        [4.3, 29, 17],
        [6, 38.5, 12],
        [7, 43.4, 8.4],
      ],
    ],
    [
      away(HOME.keeper),
      [
        [4.3, 51, -1.4],
        [6, 51.4, -2.4],
        [6.8, 51.2, -0.5],
      ],
    ],
    [
      away(HOME.rightBack),
      [
        [3, 30.5, -21.5],
        [4.3, 38, -22.8],
        [5.2, 43.6, -21.8],
        [6, 47.2, -18.8],
      ],
    ],
    [
      away(HOME.rightCentreBack),
      [
        [4.3, 41, -9],
        [6, 47, -7],
        [7, 47.4, -4],
      ],
    ],
    [
      away(HOME.leftCentreBack),
      [
        [4.3, 40, 5.5],
        [6, 45, 3.6],
        [7, 43.6, 1.6],
      ],
    ],
    [
      away(HOME.anchor),
      [
        [3, 25, -6],
        [5, 33, -3.5],
        [7, 37.6, -3],
      ],
    ],
  ]),
};

export const PASSAGES: Record<PassageName, Passage> = { possession, attack };

/** Position along a run at `t`: a smooth curve through its keys, held still outside them. */
export function runAt(keys: readonly Key[], t: number): Spot {
  const first = keys[0]!;
  const last = keys[keys.length - 1]!;
  if (t <= first[0]) return { x: first[1], z: first[2] };
  if (t >= last[0]) return { x: last[1], z: last[2] };
  const next = keys.findIndex((key) => key[0] > t);
  const a = keys[next - 1]!;
  const b = keys[next]!;
  const span = b[0] - a[0];
  // Tangents from the keys on either side, so the speed carries through each key.
  const slope = (index: number, axis: 1 | 2): number => {
    const before = keys[Math.max(0, index - 1)]!;
    const after = keys[Math.min(keys.length - 1, index + 1)]!;
    return (after[axis] - before[axis]) / (after[0] - before[0]);
  };
  const u = (t - a[0]) / span;
  const axis = (index: 1 | 2): number => {
    const from = slope(next - 1, index) * span;
    const to = slope(next, index) * span;
    return (
      (2 * u ** 3 - 3 * u ** 2 + 1) * a[index] +
      (u ** 3 - 2 * u ** 2 + u) * from +
      (-2 * u ** 3 + 3 * u ** 2) * b[index] +
      (u ** 3 - u ** 2) * to
    );
  };
  return { x: axis(1), z: axis(2) };
}

/** Where `person` is on their scripted run, and how much of their movement it decides (0 to 1). */
export function scripted(
  passage: Passage,
  person: number,
  t: number,
): { spot: Spot; weight: number } | null {
  const keys = passage.runs.get(person);
  if (!keys) return null;
  const start = keys[0]![0];
  const end = keys[keys.length - 1]![0];
  let time = t;
  if (passage.period !== null) {
    // In a loop the run may be coming up in the next round, or just over from the last one.
    if (t > end + (passage.period - (end - start)) / 2)
      time = t - passage.period;
  }
  // A passage that plays once holds its last positions: the scorer stays where they celebrate.
  const over = passage.period === null ? 0 : ramp(time, end + 0.2, end + 2.2);
  const weight = ramp(time, start - 2.6, start - 0.3) * (1 - over);
  return { spot: runAt(keys, time), weight };
}

/** The point a touch is played to: the next receiver, or the top corner. */
function playedTo(
  passage: Passage,
  index: number,
): { spot: Spot; at: number } | null {
  const next = passage.touches[index + 1];
  if (next)
    return {
      spot: runAt(passage.runs.get(next.person)!, next.receive),
      at: next.receive,
    };
  if (passage.period === null) return { spot: SHOT.target, at: GOAL_AT };
  const first = passage.touches[0]!;
  return {
    spot: runAt(passage.runs.get(first.person)!, first.receive),
    at: first.receive + passage.period,
  };
}

/** The direction, in radians, from one spot to another. 0 faces +z and a quarter turn faces +x. */
export function bearing(from: Spot, to: Spot): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

/** Turns from `from` towards `to` by `amount` (0 to 1), the short way round. */
export function turn(from: number, to: number, amount: number): number {
  const difference = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + difference * amount;
}

/** How far in front of the body, and to its right, the ball is when it is struck. */
const STRIKE = { ahead: 0.42, right: 0.14 } as const;

export type Ball = {
  x: number;
  y: number;
  z: number;
  /** Who has it, if anyone. */
  holder: number | null;
  /** The way the holder faces: along the dribble, then towards the pass. */
  facing: number;
};

/** Where the holder's ball sits: at their feet, pushed ahead with each stride. */
function dribbled(passage: Passage, index: number, t: number): Ball {
  const touch = passage.touches[index]!;
  const keys = passage.runs.get(touch.person)!;
  const spot = runAt(keys, t);
  const ahead = runAt(keys, t + 0.05);
  const to = playedTo(passage, index);
  const moving = Math.hypot(ahead.x - spot.x, ahead.z - spot.z) > 0.02;
  const pass = to ? bearing(spot, to.spot) : 0;
  const along = moving ? bearing(spot, ahead) : pass;
  const facing = turn(
    along,
    pass,
    ramp(t, touch.release - 0.55, touch.release - 0.08),
  );
  const progress = clamp(
    (t - touch.receive) / Math.max(0.01, touch.release - touch.receive),
    0,
    1,
  );
  const strides = Math.max(
    1,
    Math.round((touch.release - touch.receive) / 0.62),
  );
  const push =
    STRIKE.ahead + 0.5 * Math.abs(Math.sin(progress * strides * Math.PI));
  return {
    // Right of the way they face: turning clockwise seen from above, +x is right of -z.
    x: spot.x + Math.sin(facing) * push - Math.cos(facing) * STRIKE.right,
    z: spot.z + Math.cos(facing) * push + Math.sin(facing) * STRIKE.right,
    y: BALL_RADIUS,
    holder: touch.person,
    facing,
  };
}

/** The ball after it hits the net: it drops, bounces twice and settles. */
function inTheNet(since: number): { x: number; y: number; z: number } {
  const { target } = SHOT;
  const fall = Math.sqrt((2 * (target.y - BALL_RADIUS)) / 9.81);
  let y = target.y - (9.81 * since * since) / 2;
  if (since > fall) {
    const bounce = 0.44;
    const u = (since - fall) / bounce;
    y =
      BALL_RADIUS +
      (u < 1
        ? 0.42 * 4 * u * (1 - u)
        : u < 1.6
          ? 0.09 * 4 * ((u - 1) / 0.6) * (1 - (u - 1) / 0.6)
          : 0);
  }
  const roll = 1 - Math.exp(-since * 1.6);
  return {
    x: target.x - roll * 0.5,
    y: Math.max(BALL_RADIUS, y),
    z: target.z - roll * 0.5,
  };
}

/**
 * The ball at time `t` of a passage. `origin` is where it was when the passage was called for: it
 * waits there, then flies to the first touch.
 */
export function ballAt(
  passage: Passage,
  t: number,
  origin: { x: number; y: number; z: number },
): Ball {
  const first = passage.touches[0]!;
  if (t < first.receive) {
    const to = dribbled(passage, 0, first.receive);
    const u = clamp((t - (first.receive - ENTRY)) / ENTRY, 0, 1);
    const distance = Math.hypot(to.x - origin.x, to.z - origin.z);
    return flight(origin, to, u, distance > 18 ? distance * 0.12 : 0);
  }
  for (let index = passage.touches.length - 1; index >= 0; index -= 1) {
    const touch = passage.touches[index]!;
    if (t < touch.receive) continue;
    if (t < touch.release) return dribbled(passage, index, t);
    const to = playedTo(passage, index)!;
    const from = dribbled(passage, index, touch.release);
    if (touch.kick === "shot") {
      if (t >= to.at)
        return { ...inTheNet(t - to.at), holder: null, facing: 0 };
      const u = (t - touch.release) / (to.at - touch.release);
      const { target } = SHOT;
      return {
        x: from.x + (target.x - from.x) * u,
        z: from.z + (target.z - from.z) * u - Math.sin(u * Math.PI) * 0.35,
        y: from.y + (target.y - from.y) * u + touch.loft * 4 * u * (1 - u),
        holder: null,
        facing: 0,
      };
    }
    const next = passage.touches[index + 1];
    const receiver = next
      ? dribbled(passage, index + 1, next.receive)
      : dribbled(passage, 0, first.receive);
    return flight(
      from,
      receiver,
      clamp((t - touch.release) / (to.at - touch.release), 0, 1),
      touch.loft,
    );
  }
  return dribbled(passage, 0, first.receive);
}

/** A pass: quick off the foot, slowing as it rolls. `loft` lifts it off the ground. */
function flight(
  from: { x: number; y: number; z: number },
  to: Spot,
  u: number,
  loft: number,
): Ball {
  const along = 1 - (1 - u) ** 1.3;
  return {
    x: from.x + (to.x - from.x) * along,
    z: from.z + (to.z - from.z) * along,
    y: BALL_RADIUS + (from.y - BALL_RADIUS) * (1 - u) + loft * 4 * u * (1 - u),
    holder: null,
    facing: 0,
  };
}

/** A clip played over someone's running, and how far into it they are. */
export type Action = { clip: "pass" | "kick" | "dive"; time: number };

/** Seconds from the start of each clip to the moment the foot meets the ball (set by the capture). */
export const CONTACT = { pass: 0.4, kick: 0.5 } as const;
const LENGTH = { pass: 1, kick: 1.15 } as const;

export function actionAt(
  name: PassageName,
  person: number,
  t: number,
): Action | null {
  const passage = PASSAGES[name];
  if (name === "attack" && person === away(HOME.keeper) && t >= DIVE_AT)
    return { clip: "dive", time: t - DIVE_AT };
  for (const touch of passage.touches) {
    if (touch.person !== person) continue;
    const clip = touch.kick === "shot" ? "kick" : "pass";
    const time = t - touch.release + CONTACT[clip];
    if (time >= 0 && time < LENGTH[clip]) return { clip, time };
  }
  return null;
}

/** The way someone must face because they are striking the ball, or null when they are free. */
export function strikeFacing(
  name: PassageName,
  person: number,
  t: number,
): number | null {
  const passage = PASSAGES[name];
  const index = passage.touches.findIndex((touch) => touch.person === person);
  const touch = passage.touches[index];
  if (!touch || t < touch.release - 0.5 || t > touch.release + 0.4) return null;
  const spot = runAt(passage.runs.get(person)!, touch.release);
  return bearing(spot, playedTo(passage, index)!.spot);
}
