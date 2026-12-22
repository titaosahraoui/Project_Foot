import { BALL_RADIUS, clamp, PITCH, type Spot } from "./pitch";
import {
  actionAt,
  ballAt,
  bearing,
  CELEBRATION,
  CONTACT,
  ENTRY,
  GOAL_AT,
  PASSAGES,
  runAt,
  scripted,
  SHOT,
  strikeFacing,
  turn,
  type Action,
  type Ball,
  type PassageName,
} from "./passage";
import { HOME, REFEREE, PEOPLE } from "./people";

/**
 * The live match. `stepMatch` advances the scripted ball and steers everyone else around it: the
 * Teams keep their shape, the nearest opponent presses, and people run with human speed and
 * acceleration, so a jump from one passage to the other is them running there.
 */

export type Mover = {
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Radians; 0 faces +z, a quarter turn faces +x. */
  heading: number;
  speed: number;
  /** Turning speed, in radians per second: the body leans into it. */
  turning: number;
  action: Action | null;
  /** How much they are celebrating, 0 to 1. */
  joy: number;
  /** Arms spread wide while running, 0 to 1: the scorer. */
  armsOut: number;
  /** Where they were heading last step, to match its speed. */
  aim: Spot;
};

export type Match = {
  passage: PassageName;
  /** Seconds into the passage. Negative before its first touch. */
  t: number;
  /** Seconds the match has been running, for idle movement. */
  clock: number;
  /** Still the opening kick-off: everyone waits in place until the ball moves. */
  opening: boolean;
  origin: { x: number; y: number; z: number };
  ball: Ball;
  /** The ball, smoothed: what cameras and the Teams' shape follow. */
  focus: Spot;
  people: Mover[];
  /** Who is closing the ball down. */
  presser: number;
};

/** The visitor's place in the page: 0 is the hero, then each step of the loop is one unit from 1. */
export type Journey = { position: number };

/** Where in the journey the attack is called for: halfway through step 3, so step 4 is the goal. */
const ATTACK_FROM = 3.5;
/** Scrolling back above here returns to the passing move. */
const POSSESSION_BELOW = 3.3;

const OPENING_WAIT = 1.6;

/** Teammates who reach the scorer, in the order they stand around them. */
const HUDDLE: readonly number[] = [
  HOME.leftWing,
  HOME.rightWing,
  HOME.leftMid,
  HOME.rightMid,
  HOME.anchor,
  HOME.rightBack,
];

export function createMatch(): Match {
  const origin = { x: 0, y: BALL_RADIUS, z: 0 };
  return {
    passage: "possession",
    t: -ENTRY - OPENING_WAIT,
    clock: 0,
    opening: true,
    origin,
    ball: { ...origin, holder: null, facing: 0 },
    focus: { x: 0, z: 0 },
    presser: 11 + HOME.anchor,
    people: PEOPLE.map(({ kickOff }, index) => ({
      x: kickOff.x,
      z: kickOff.z,
      vx: 0,
      vz: 0,
      heading:
        index === HOME.striker
          ? -Math.PI / 2
          : bearing(kickOff, { x: 0, z: 0 }),
      speed: 0,
      turning: 0,
      action: null,
      joy: 0,
      armsOut: 0,
      aim: { ...kickOff },
    })),
  };
}

/** Seconds since the ball went in, or a negative number before that. */
export function sinceGoal(match: Match): number {
  return match.passage === "attack" ? match.t - GOAL_AT : -Infinity;
}

/**
 * How fast the match runs. The shot is in slow motion; a visitor who is already scrolling past the
 * goal sees it sooner.
 */
export function tempo(match: Match, journey: Journey): number {
  if (match.passage !== "attack" || match.t >= GOAL_AT + 0.5) return 1;
  if (journey.position > 4.5) return 2;
  const struck = match.t > SHOT.at - 0.25;
  if (struck) return 0.42;
  return journey.position > 4 ? 1.25 : 1;
}

function call(match: Match, passage: PassageName): void {
  match.passage = passage;
  match.t = PASSAGES[passage].touches[0]!.receive - ENTRY;
  match.origin = { x: match.ball.x, y: match.ball.y, z: match.ball.z };
  match.opening = false;
}

/** Switches passage when the scroll asks for it, on the next pass so the change is a pass itself. */
function direct(match: Match, journey: Journey, hadBall: boolean): void {
  if (match.passage === "possession" && journey.position >= ATTACK_FROM) {
    const released = hadBall && match.ball.holder === null;
    if (released || journey.position >= 4) call(match, "attack");
  } else if (
    match.passage === "attack" &&
    journey.position < POSSESSION_BELOW
  ) {
    call(match, "possession");
  }
}

/** Where someone stands when they have no scripted run: the Team's shape, moved with the ball. */
function shape(match: Match, index: number): Spot {
  const person = PEOPLE[index]!;
  const { base, side, keeper } = person;
  const { focus } = match;
  // Nobody stands perfectly still in open play.
  const drift = {
    x: Math.sin(match.clock * 0.41 + index * 2.4) * 1.3,
    z: Math.cos(match.clock * 0.33 + index * 1.7) * 1.3,
  };
  if (side === "referee") {
    return {
      x: focus.x - 7 + drift.x,
      z: focus.z * 0.55 + (focus.z > 0 ? -7 : 7) + drift.z,
    };
  }
  if (keeper) {
    const out = side === "home" ? 1 : -1;
    const advance = clamp((focus.x * out + 40) * 0.09, 0, 9);
    return { x: base.x + out * advance, z: focus.z * 0.1 + drift.z * 0.4 };
  }
  const attacking = side === "home";
  const x =
    base.x +
    focus.x * (attacking ? 0.62 : 0.5) +
    (attacking ? 5 : 2.5) +
    drift.x;
  // The defending Team keeps narrower and shifts across further.
  const z =
    base.z * (attacking ? 0.95 : 0.72) +
    focus.z * (attacking ? 0.18 : 0.36) +
    drift.z;
  return {
    x: clamp(x, -PITCH.halfLength + 3, PITCH.halfLength - 3),
    z: clamp(z, -PITCH.halfWidth + 1.5, PITCH.halfWidth - 1.5),
  };
}

/** The away outfield player closest to the ball. Only a clearly closer one takes over. */
function choosePresser(match: Match): number {
  const passage = PASSAGES[match.passage];
  const distance = (index: number) => {
    const { x, z } = match.people[index]!;
    return Math.hypot(x - match.ball.x, z - match.ball.z);
  };
  let best = match.presser;
  for (let index = 12; index < 22; index += 1) {
    if (passage.runs.has(index)) continue;
    if (distance(index) < distance(best) - 2) best = index;
  }
  return best;
}

type Aim = { spot: Spot; pace: number; tight: boolean };

/** Where someone wants to be right now, and how hard they will run to get there. */
function aimOf(match: Match, index: number): Aim {
  const person = PEOPLE[index]!;
  if (match.opening && match.t < -ENTRY)
    return { spot: person.kickOff, pace: 2, tight: false };

  const celebrating = sinceGoal(match);
  const passage = PASSAGES[match.passage];

  if (celebrating > 0.25 && index !== HOME.striker) {
    const place = HUDDLE.indexOf(index);
    if (place >= 0) {
      const angle = (place / HUDDLE.length) * Math.PI * 2 + 0.4;
      const radius = 1.5 + (place % 2) * 0.7;
      const spot = {
        x: CELEBRATION.x + Math.sin(angle) * radius,
        z: CELEBRATION.z + Math.cos(angle) * radius,
      };
      return { spot, pace: 6.4, tight: false };
    }
    if (person.side === "home")
      return { spot: match.people[index]!, pace: 1, tight: false };
    // The other Team walks back for the restart, slowly.
    const { base } = person;
    return {
      spot: { x: base.x * 0.85, z: base.z * 0.9 },
      pace: person.keeper ? 0 : 1.25,
      tight: false,
    };
  }

  const free = shape(match, index);
  let spot = free;
  if (index === match.presser && match.ball.x < 30) {
    // Goal side of the ball, close enough to block the way forward.
    const toGoal = bearing(match.ball, { x: PITCH.halfLength, z: 0 });
    spot = {
      x: match.ball.x + Math.sin(toGoal) * 2.3,
      z: match.ball.z + Math.cos(toGoal) * 2.3,
    };
  }

  const run = scripted(passage, index, match.t);
  if (!run || run.weight === 0) return { spot, pace: 7, tight: false };
  return {
    spot: {
      x: spot.x + (run.spot.x - spot.x) * run.weight,
      z: spot.z + (run.spot.z - spot.z) * run.weight,
    },
    pace: 9.5,
    tight: run.weight > 0.6,
  };
}

function facingOf(match: Match, index: number, mover: Mover): number {
  const strike = strikeFacing(match.passage, index, match.t);
  if (strike !== null) return strike;
  if (match.opening && index === HOME.striker && match.t < -ENTRY + 0.4)
    return -Math.PI / 2;
  if (match.ball.holder === index) return match.ball.facing;
  const travelling = Math.atan2(mover.vx, mover.vz);
  if (
    sinceGoal(match) > 0.5 &&
    PEOPLE[index]!.side === "home" &&
    mover.speed < 1
  ) {
    return bearing(
      mover,
      index === HOME.striker ? { x: PITCH.halfLength + 8, z: 24 } : CELEBRATION,
    );
  }
  // Walking pace: watch the ball. Any faster: look where you run.
  const watching = bearing(mover, match.ball);
  return turn(watching, travelling, clamp((mover.speed - 1.2) / 1.6, 0, 1));
}

function moveTowards(mover: Mover, aim: Aim, dt: number): void {
  const aimed = {
    x: (aim.spot.x - mover.aim.x) / dt,
    z: (aim.spot.z - mover.aim.z) / dt,
  };
  // A target that jumped is a new target, not a fast one.
  const steady = Math.hypot(aimed.x, aimed.z) < 11 ? 1 : 0;
  mover.aim = { x: aim.spot.x, z: aim.spot.z };

  const eagerness = aim.tight ? 5 : 1.9;
  let vx = aimed.x * steady + (aim.spot.x - mover.x) * eagerness;
  let vz = aimed.z * steady + (aim.spot.z - mover.z) * eagerness;
  const wanted = Math.hypot(vx, vz);
  const allowed = wanted < 0.3 && !aim.tight ? 0 : Math.min(wanted, aim.pace);
  const scale = wanted > 0 ? allowed / wanted : 0;
  vx *= scale;
  vz *= scale;

  const change = Math.hypot(vx - mover.vx, vz - mover.vz);
  const limit = (aim.tight ? 26 : 7) * dt;
  const share = change > limit ? limit / change : 1;
  mover.vx += (vx - mover.vx) * share;
  mover.vz += (vz - mover.vz) * share;
  mover.x += mover.vx * dt;
  mover.z += mover.vz * dt;
  mover.speed = Math.hypot(mover.vx, mover.vz);
}

/** Keeps people an arm's length apart. */
function separate(people: Mover[]): void {
  const room = 0.85;
  for (let a = 0; a < people.length; a += 1) {
    for (let b = a + 1; b < people.length; b += 1) {
      const one = people[a]!;
      const two = people[b]!;
      const dx = two.x - one.x;
      const dz = two.z - one.z;
      const distance = Math.hypot(dx, dz);
      if (distance >= room || distance === 0) continue;
      const push = ((room - distance) / distance) * 0.12;
      one.x -= dx * push;
      one.z -= dz * push;
      two.x += dx * push;
      two.z += dz * push;
    }
  }
}

const ease = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));

/** Advances the match by `dt` seconds of real time. */
export function stepMatch(match: Match, dt: number, journey: Journey): void {
  if (dt <= 0) return;
  const step = dt * tempo(match, journey);
  const hadBall = match.ball.holder !== null;
  match.clock += step;
  match.t += step;
  const { period } = PASSAGES[match.passage];
  if (period !== null && match.t >= period) match.t -= period;
  if (match.opening && match.t > 0) match.opening = false;

  const passage = PASSAGES[match.passage];
  match.ball = ballAt(passage, match.t, match.origin);
  direct(match, journey, hadBall);

  const goal = sinceGoal(match);
  const follow = goal > 0.6 ? CELEBRATION : match.ball;
  match.focus.x = ease(match.focus.x, follow.x, 1.7, step);
  match.focus.z = ease(match.focus.z, follow.z, 1.7, step);
  match.presser = choosePresser(match);

  match.people.forEach((mover, index) => {
    moveTowards(mover, aimOf(match, index), step);

    const before = mover.heading;
    const rate = mover.speed > 4 ? 7 : 9;
    mover.heading = turn(
      mover.heading,
      facingOf(match, index, mover),
      1 - Math.exp(-rate * step),
    );
    const turned =
      Math.atan2(
        Math.sin(mover.heading - before),
        Math.cos(mover.heading - before),
      ) / step;
    mover.turning = ease(mover.turning, clamp(turned, -4, 4), 8, step);

    mover.action = actionAt(match.passage, index, match.t);
    if (match.opening && index === HOME.striker) {
      const time = match.t + ENTRY + CONTACT.pass;
      if (time >= 0 && time < 1) mover.action = { clip: "pass", time };
    }

    const home = PEOPLE[index]!.side === "home";
    const settled = index === HOME.striker ? goal > 2.6 : mover.speed < 1.4;
    mover.joy = ease(
      mover.joy,
      home && goal > 0.35 && settled ? 1 : 0,
      4,
      step,
    );
    mover.armsOut = ease(
      mover.armsOut,
      index === HOME.striker && goal > 0.3 && goal < 2.7 ? 1 : 0,
      5,
      step,
    );
  });
  separate(match.people);

  // The holder may be a step off their mark after a change of passage: the ball stays at their feet.
  const { holder } = match.ball;
  if (holder !== null) {
    const spot = runAt(passage.runs.get(holder)!, match.t);
    const mover = match.people[holder]!;
    match.ball.x += mover.x - spot.x;
    match.ball.z += mover.z - spot.z;
  }
}

export { REFEREE };
