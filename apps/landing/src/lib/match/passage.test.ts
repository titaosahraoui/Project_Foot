import { describe, expect, it } from "vitest";
import { BALL_RADIUS, PITCH, GOAL } from "./pitch";
import {
  actionAt,
  ballAt,
  CONTACT,
  GOAL_AT,
  PASSAGES,
  runAt,
  scripted,
  SHOT,
  strikeFacing,
} from "./passage";
import { away, HOME, PEOPLE } from "./people";

const centre = { x: 0, y: BALL_RADIUS, z: 0 };
const names = ["possession", "attack"] as const;

describe("the line-up", () => {
  it("is two Teams of eleven and a referee", () => {
    expect(PEOPLE.filter((person) => person.side === "home")).toHaveLength(11);
    expect(PEOPLE.filter((person) => person.side === "away")).toHaveLength(11);
    expect(PEOPLE).toHaveLength(23);
  });

  it("lines up for kick-off in its own half, the away Team outside the centre circle", () => {
    for (const [index, person] of PEOPLE.entries()) {
      // The striker takes it, from the other side of the ball.
      if (person.side === "home" && index !== HOME.striker)
        expect(person.kickOff.x).toBeLessThan(0);
      if (person.side === "away") {
        expect(person.kickOff.x).toBeGreaterThan(0);
        expect(Math.hypot(person.kickOff.x, person.kickOff.z)).toBeGreaterThan(
          PITCH.centreCircle,
        );
      }
    }
  });
});

describe.each(names)("the %s passage", (name) => {
  const passage = PASSAGES[name];

  it("never asks anyone to run faster than a person can", () => {
    for (const keys of passage.runs.values()) {
      const end = keys[keys.length - 1]![0];
      for (let t = keys[0]![0]; t < end; t += 0.05) {
        const a = runAt(keys, t);
        const b = runAt(keys, t + 0.05);
        expect(Math.hypot(b.x - a.x, b.z - a.z) / 0.05).toBeLessThan(9);
      }
    }
  });

  it("keeps every run on the Pitch", () => {
    for (const keys of passage.runs.values()) {
      for (const [, x, z] of keys) {
        expect(Math.abs(x)).toBeLessThan(PITCH.halfLength);
        expect(Math.abs(z)).toBeLessThan(PITCH.halfWidth);
      }
    }
  });

  it("brings the ball to the feet of each player who receives it", () => {
    for (const touch of passage.touches) {
      const ball = ballAt(passage, touch.receive, centre);
      const spot = runAt(passage.runs.get(touch.person)!, touch.receive);
      expect(Math.hypot(ball.x - spot.x, ball.z - spot.z)).toBeLessThan(0.6);
    }
  });

  it("never lets the ball jump", () => {
    const end = passage.period ?? GOAL_AT + 3;
    let before = ballAt(passage, -1, centre);
    for (let t = -1; t < end; t += 0.01) {
      const ball = ballAt(passage, t, centre);
      // 0.45 m in a hundredth of a second is 45 m/s, harder than anyone strikes it.
      expect(
        Math.hypot(ball.x - before.x, ball.y - before.y, ball.z - before.z),
      ).toBeLessThan(0.45);
      expect(ball.y).toBeGreaterThanOrEqual(BALL_RADIUS - 1e-6);
      before = ball;
    }
  });
});

describe("the passing move", () => {
  it("ends where it begins, so it can loop", () => {
    const passage = PASSAGES.possession;
    const end = ballAt(passage, passage.period! - 1e-6, centre);
    const start = ballAt(passage, 0, centre);
    expect(end.x).toBeCloseTo(start.x, 2);
    expect(end.z).toBeCloseTo(start.z, 2);
  });

  it("starts a player's run before the loop comes round to them", () => {
    const passage = PASSAGES.possession;
    // The anchor receives at 0: just before the end of the loop they are already on their way.
    expect(
      scripted(passage, HOME.anchor, passage.period! - 0.4)?.weight,
    ).toBeGreaterThan(0.9);
  });
});

describe("the goal", () => {
  it("goes in between the posts and under the bar", () => {
    const passage = PASSAGES.attack;
    let crossed = ballAt(passage, SHOT.at, centre);
    for (let t = SHOT.at; crossed.x < PITCH.halfLength; t += 0.002)
      crossed = ballAt(passage, t, centre);
    expect(Math.abs(crossed.z)).toBeLessThan(GOAL.width / 2 - BALL_RADIUS);
    expect(crossed.y).toBeLessThan(GOAL.height - BALL_RADIUS);
  });

  it("leaves the ball at rest inside the net", () => {
    const ball = ballAt(PASSAGES.attack, GOAL_AT + 5, centre);
    expect(ball.y).toBeCloseTo(BALL_RADIUS, 5);
    expect(ball.x).toBeGreaterThan(PITCH.halfLength);
    expect(ball.x).toBeLessThan(PITCH.halfLength + GOAL.depth);
  });
});

describe("strikes", () => {
  it("times the clip so the foot meets the ball as it leaves", () => {
    expect(actionAt("attack", HOME.striker, SHOT.at)).toEqual({
      clip: "kick",
      time: CONTACT.kick,
    });
    expect(actionAt("attack", HOME.striker, SHOT.at - 1)).toBeNull();
  });

  it("sends the keeper diving once, and leaves them down", () => {
    const keeper = away(HOME.keeper);
    expect(actionAt("attack", keeper, SHOT.at - 1)).toBeNull();
    expect(actionAt("attack", keeper, GOAL_AT + 2)?.clip).toBe("dive");
    expect(actionAt("possession", keeper, GOAL_AT)).toBeNull();
  });

  it("faces the scorer towards the goal", () => {
    // A quarter turn is +x, where the goal is.
    expect(strikeFacing("attack", HOME.striker, SHOT.at)).toBeCloseTo(
      Math.PI / 2,
      0,
    );
    expect(strikeFacing("attack", HOME.striker, 1)).toBeNull();
  });
});
