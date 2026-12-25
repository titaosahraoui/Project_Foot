import type { DivisionLevel } from "@footconnect/shared";
import { divisionPalette, stadium } from "@footconnect/ui";

/**
 * The Stitched ball: the artwork of a Division's badge. A pentagon gains one football panel per
 * Division, clockwise from the upper right, and Diamond is the whole ball. The number of panels
 * carries the level; the metal's colour only follows. Points are in a 100 by 100 box.
 */

/** One polygon of the drawing. */
export interface BallShape {
  points: string;
  fill: string;
  stroke?: string;
  strokeOpacity?: number;
  strokeWidth?: number;
  dash?: string;
}

export interface BallArtwork {
  /** The disc behind the full drawing, with its edge. */
  ring: { fill: string; stroke: string } | null;
  /** The five panels, clockwise from the upper right. The empty ones stay visible. */
  panels: { earned: boolean; shapes: BallShape[] }[];
  pentagon: BallShape[];
  /** In the middle of the full Diamond badge. */
  star: BallShape | null;
}

/** "full" has raised, stitched panels and a ring; "flat" is for a badge beside a word. */
export type BallDrawing = "flat" | "full";

/** An earned piece of the ball: the pentagon, or a panel, 0 to 4 clockwise from the upper right. */
export type BallPieceName = "pentagon" | 0 | 1 | 2 | 3 | 4;

/** The way a panel points from the middle of the ball, in degrees, clockwise from the right. */
export function panelAngle(panel: number): number {
  return -54 + panel * 72;
}

/** The smallest size, in points, at which the full drawing's stitches can be seen. */
const FULL_FROM = 28;

export function ballDrawing(size: number): BallDrawing {
  return size < FULL_FROM ? "flat" : "full";
}

type Point = [number, number];
type Metal = (typeof divisionPalette)[DivisionLevel];

const FIFTHS = [0, 1, 2, 3, 4] as const;
const CENTRE: Point = [50, 50];
const STAR: Point[] = [
  [50, 41.5],
  [52, 48],
  [58.5, 50],
  [52, 52],
  [50, 58.5],
  [48, 52],
  [41.5, 50],
  [48, 48],
];

const radians = (degrees: number) => (degrees * Math.PI) / 180;

function polar(radius: number, degrees: number, [x, y]: Point = CENTRE): Point {
  return [x + radius * Math.cos(radians(degrees)), y + radius * Math.sin(radians(degrees))];
}

function points(corners: Point[]): string {
  return corners.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
}

function pentagonCorners(radius: number): Point[] {
  return FIFTHS.map((i) => polar(radius, -90 + i * 72));
}

/** The shade of a facet by the way it faces, with the light from the upper left. */
function facetShade(metal: Metal, degrees: number): string {
  const lit = Math.cos(radians(degrees - 235));
  if (lit > 0.75) return metal.highlight;
  if (lit > 0.25) return metal.light;
  return lit > -0.35 ? metal.mid : metal.dark;
}

/** The five corners of the panel that points towards `middle` degrees. */
function panelCorners(middle: number, drawing: BallDrawing): Point[] {
  const size = drawing === "flat" ? { inner: 20, outer: 40, tip: 50, gap: 4.2 } : { inner: 18.5, outer: 39, tip: 46, gap: 2.6 };
  // Moved out from the pentagon, so a gap shows between them.
  const out = (corner: Point) => polar(size.gap, middle, corner);
  return [
    out(polar(size.inner, middle - 36)),
    out(polar(size.outer, middle - 31)),
    polar(size.tip, middle),
    out(polar(size.outer, middle + 31)),
    out(polar(size.inner, middle + 36)),
  ];
}

/** An earned panel of the full drawing: five facets around a smaller face with a line of stitches. */
function raisedPanel(metal: Metal, middle: number, corners: Point[], faceFill: string): BallShape[] {
  const centre = polar(32, middle);
  const inset = ([x, y]: Point): Point => [x + (centre[0] - x) * 0.26, y + (centre[1] - y) * 0.26];
  const facets = corners.map((corner, i): BallShape => {
    const next = corners[(i + 1) % corners.length]!;
    const facing = Math.atan2((corner[1] + next[1]) / 2 - centre[1], (corner[0] + next[0]) / 2 - centre[0]);
    return {
      points: points([corner, next, inset(next), inset(corner)]),
      fill: facetShade(metal, (facing * 180) / Math.PI),
    };
  });
  const face: BallShape = {
    points: points(corners.map(inset)),
    fill: faceFill,
    stroke: metal.highlight,
    strokeOpacity: 0.55,
    strokeWidth: 0.8,
    dash: "2.2 1.6",
  };
  return [...facets, face];
}

function emptyPanel(corners: Point[], drawing: BallDrawing): BallShape {
  if (drawing === "flat") return { points: points(corners), fill: stadium.badgeEmptyFlat };
  return {
    points: points(corners),
    fill: stadium.badgeEmpty,
    stroke: stadium.badgeEmptyEdge,
    strokeWidth: 0.9,
    dash: "2.4 2",
  };
}

function pentagon(level: DivisionLevel, metal: Metal, drawing: BallDrawing): BallShape[] {
  if (drawing === "flat") return [{ points: points(pentagonCorners(20)), fill: metal.highlight }];
  const corners = pentagonCorners(18.5);
  const facets = corners.map((corner, i) => ({
    points: points([corner, corners[(i + 1) % 5]!, CENTRE]),
    fill: facetShade(metal, -54 + i * 72),
  }));
  return [...facets, { points: points(pentagonCorners(12.2)), fill: level === 6 ? metal.highlight : metal.deep }];
}

/** The pentagon while there is no Division: still to earn, like the panels around it. */
function emptyPentagon(drawing: BallDrawing): BallShape {
  return emptyPanel(pentagonCorners(drawing === "flat" ? 20 : 18.5), drawing);
}

/** The drawing of a Division's badge, or the empty ball while there is none. `faceFill` is the gradient the full drawing's raised panels use. */
export function divisionBall(level: DivisionLevel | null, drawing: BallDrawing, faceFill: string): BallArtwork {
  const metal = divisionPalette[level ?? 1];
  const full = drawing === "full";
  const filled = level === null ? 0 : level - 1;
  return {
    ring: full ? { fill: stadium.badgeDisc, stroke: metal.dark } : null,
    panels: FIFTHS.map((i) => {
      const middle = panelAngle(i);
      const corners = panelCorners(middle, drawing);
      const earned = i < filled;
      if (!earned) return { earned, shapes: [emptyPanel(corners, drawing)] };
      return {
        earned,
        shapes: full ? raisedPanel(metal, middle, corners, faceFill) : [{ points: points(corners), fill: metal.light }],
      };
    }),
    pentagon: level === null ? [emptyPentagon(drawing)] : pentagon(level, metal, drawing),
    star: full && level === 6 ? { points: points(STAR), fill: metal.dark } : null,
  };
}
