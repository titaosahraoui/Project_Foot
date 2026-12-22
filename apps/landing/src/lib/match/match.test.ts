import { describe, expect, it } from "vitest";
import { PITCH } from "./pitch";
import { createMatch, sinceGoal, stepMatch, tempo, type Match } from "./match";
import { CELEBRATION, SHOT } from "./passage";
import { HOME, PEOPLE } from "./people";

const FRAME = 1 / 60;

/** Plays `seconds` of the match with the visitor resting at `position`. */
function play(
  match: Match,
  seconds: number,
  position: number,
  each?: () => void,
): Match {
  for (let time = 0; time < seconds; time += FRAME) {
    stepMatch(match, FRAME, { position });
    each?.();
  }
  return match;
}

describe("open play", () => {
  it("kicks off by itself and moves the ball", () => {
    const match = createMatch();
    play(match, 1, 0);
    expect(match.ball.x).toBe(0);
    play(match, 5, 0);
    expect(Math.hypot(match.ball.x, match.ball.z)).toBeGreaterThan(4);
  });

  it("goes on for as long as the visitor stays, with everyone on the Pitch and moving like people", () => {
    const match = createMatch();
    const furthest = { x: 0, z: 0, speed: 0 };
    play(match, 60, 1, () => {
      for (const mover of match.people) {
        furthest.x = Math.max(furthest.x, Math.abs(mover.x));
        furthest.z = Math.max(furthest.z, Math.abs(mover.z));
        furthest.speed = Math.max(furthest.speed, mover.speed);
      }
    });
    expect(furthest.x).toBeLessThan(PITCH.halfLength + 1);
    expect(furthest.z).toBeLessThan(PITCH.halfWidth + 1);
    expect(furthest.speed).toBeLessThan(9.6);
    expect(match.people.every((mover) => Number.isFinite(mover.heading))).toBe(
      true,
    );
    expect(match.passage).toBe("possession");
  });

  it("keeps the ball at the feet of whoever has it", () => {
    const match = play(createMatch(), 8, 1);
    play(match, 20, 1, () => {
      const { holder } = match.ball;
      if (holder === null) return;
      const mover = match.people[holder]!;
      expect(
        Math.hypot(match.ball.x - mover.x, match.ball.z - mover.z),
      ).toBeLessThan(1.3);
    });
  });
});

describe("the attack", () => {
  it("starts on a pass once the visitor is halfway through step 3", () => {
    const match = play(createMatch(), 9, 3.2);
    expect(match.passage).toBe("possession");
    play(match, 4, 3.6);
    expect(match.passage).toBe("attack");
  });

  it("ends in a goal, and the Team runs to the scorer", () => {
    const match = play(createMatch(), 9, 3.2);
    play(match, 22, 4.2);
    expect(sinceGoal(match)).toBeGreaterThan(3);
    const scorer = match.people[HOME.striker]!;
    expect(
      Math.hypot(scorer.x - CELEBRATION.x, scorer.z - CELEBRATION.z),
    ).toBeLessThan(1.5);
    const close = match.people.filter(
      (mover, index) =>
        PEOPLE[index]!.side === "home" &&
        Math.hypot(mover.x - scorer.x, mover.z - scorer.z) < 4,
    );
    expect(close.length).toBeGreaterThanOrEqual(6);
    expect(scorer.joy).toBeGreaterThan(0.9);
  });

  it("has the scorer on the ball when it is struck, even when called for at once", () => {
    const match = play(createMatch(), 0.2, 0);
    let gap = Infinity;
    play(match, 14, 4.2, () => {
      if (match.passage === "attack" && Math.abs(match.t - SHOT.at) < 0.02) {
        const scorer = match.people[HOME.striker]!;
        gap = Math.min(
          gap,
          Math.hypot(match.ball.x - scorer.x, match.ball.z - scorer.z),
        );
      }
    });
    expect(gap).toBeLessThan(0.8);
  });

  it("goes back to open play when the visitor scrolls back up", () => {
    const match = play(play(createMatch(), 9, 3.2), 14, 4.5);
    play(match, 12, 2.5);
    expect(match.passage).toBe("possession");
    expect(match.ball.x).toBeLessThan(20);
    expect(match.people[HOME.striker]!.joy).toBeLessThan(0.05);
  });
});

describe("tempo", () => {
  it("is real time in open play, slow for the shot, and quick for a visitor already past it", () => {
    const match = createMatch();
    expect(tempo(match, { position: 1 })).toBe(1);
    match.passage = "attack";
    match.t = SHOT.at;
    expect(tempo(match, { position: 4.2 })).toBeLessThan(0.5);
    match.t = 2;
    expect(tempo(match, { position: 5 })).toBeGreaterThan(1.5);
  });
});
