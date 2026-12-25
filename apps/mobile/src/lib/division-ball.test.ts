import { DIVISIONS, type DivisionLevel } from "@footconnect/shared";
import { colors, divisionPalette } from "@footconnect/ui";
import { describe, expect, it } from "vitest";
import { ballDrawing, divisionBall, type BallShape, type BallArtwork } from "./division-ball";
import { looksLime } from "./looks-lime";

const levels = DIVISIONS.map((d) => d.level);
const drawings = ["flat", "full"] as const;
const FACE = "url(#face)";

/** The middle of a panel, from the corners it is drawn with. */
function middle(shapes: BallShape[]): { x: number; y: number } {
  const corners = shapes.flatMap((s) => s.points.split(" ").map((p) => p.split(",").map(Number)));
  const mean = (axis: 0 | 1) => corners.reduce((sum, c) => sum + c[axis]!, 0) / corners.length;
  return { x: mean(0), y: mean(1) };
}

function shapesOf(ball: BallArtwork): BallShape[] {
  return [...ball.panels.flatMap((p) => p.shapes), ...ball.pentagon, ...(ball.star ? [ball.star] : [])];
}

/** Whether any of the Division's metal is in these shapes. */
function inMetal(level: DivisionLevel, shapes: BallShape[]): boolean {
  const metal: string[] = Object.values(divisionPalette[level]);
  return shapes.some((s) => metal.includes(s.fill) || s.fill === FACE);
}

describe("divisionBall", () => {
  it.each(drawings)("shows one more panel in metal per Division in the %s drawing, from none to all five", (drawing) => {
    const counts = levels.map(
      (level) => divisionBall(level, drawing, FACE).panels.filter((p) => inMetal(level, p.shapes)).length,
    );
    expect(counts).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it.each(drawings)("fills the %s drawing's panels clockwise from the upper right, and keeps the empty ones", (drawing) => {
    const { panels } = divisionBall(3, drawing, FACE);
    expect(panels.map((p) => p.earned)).toEqual([true, true, false, false, false]);
    const [first, second, third, fourth, fifth] = panels.map((p) => middle(p.shapes));
    expect(first!.x > 50 && first!.y < 50).toBe(true); // upper right
    expect(second!.x > 50 && second!.y > 50).toBe(true); // lower right
    expect(third!.x).toBeCloseTo(50, 0); // the bottom
    expect(third!.y).toBeGreaterThan(50);
    expect(fourth!.x < 50 && fourth!.y > 50).toBe(true); // lower left
    expect(fifth!.x < 50 && fifth!.y < 50).toBe(true); // upper left
  });

  it("draws the empty panels of the full badge as dashed outlines", () => {
    const empty = divisionBall(1, "full", FACE).panels.flatMap((p) => p.shapes);
    expect(empty).toHaveLength(5);
    for (const shape of empty) expect(shape.dash).toBeDefined();
  });

  it("puts a star in the middle of the full Diamond badge, and nowhere else", () => {
    expect(levels.filter((level) => divisionBall(level, "full", FACE).star)).toEqual([6]);
    expect(levels.filter((level) => divisionBall(level, "flat", FACE).star)).toEqual([]);
  });

  it("is an empty ball with no Division: every panel and the pentagon still to earn", () => {
    const ball = divisionBall(null, "full", FACE);
    expect(ball.panels.map((p) => p.earned)).toEqual([false, false, false, false, false]);
    expect(ball.star).toBeNull();
    expect(ball.ring).not.toBeNull();
    expect(shapesOf(ball)).toHaveLength(6);
    for (const level of levels) expect(inMetal(level, shapesOf(ball))).toBe(false);
    for (const shape of shapesOf(ball)) expect(shape.dash).toBeDefined();
  });

  it("has a ring in the full drawing only", () => {
    expect(divisionBall(4, "full", FACE).ring).not.toBeNull();
    expect(divisionBall(4, "flat", FACE).ring).toBeNull();
  });

  it("is never lime, which is kept for the one primary action", () => {
    expect(looksLime(colors.brand)).toBe(true);
    for (const level of levels) {
      for (const metal of Object.values(divisionPalette[level])) expect(looksLime(metal)).toBe(false);
      for (const drawing of drawings) {
        for (const { fill } of shapesOf(divisionBall(level, drawing, FACE))) {
          if (fill.startsWith("#")) expect(looksLime(fill)).toBe(false);
        }
      }
    }
  });
});

describe("ballDrawing", () => {
  it("is flat under 28 points and full from there", () => {
    expect(ballDrawing(17)).toBe("flat");
    expect(ballDrawing(27.9)).toBe("flat");
    expect(ballDrawing(28)).toBe("full");
    expect(ballDrawing(104)).toBe("full");
  });
});
