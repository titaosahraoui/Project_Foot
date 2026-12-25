import type { DivisionLevel } from "@footconnect/shared";
import { divisionPalette } from "@footconnect/ui";
import * as React from "react";
import Svg, { Circle, Defs, LinearGradient, Polygon, Stop } from "react-native-svg";
import { ballDrawing, divisionBall, type BallShape } from "../../lib/division-ball";
import type { BallPieceName } from "../../lib/promotion-timeline";

function Shape({ shape }: { shape: BallShape }) {
  return (
    <Polygon
      points={shape.points}
      fill={shape.fill}
      stroke={shape.stroke}
      strokeOpacity={shape.strokeOpacity}
      strokeWidth={shape.strokeWidth}
      strokeDasharray={shape.dash}
    />
  );
}

/** Each drawing has its own gradient id, which on web is global to the page. */
function useFaceId(): string {
  return `division-face-${React.useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
}

/** The gradient on a raised panel's face, in the Division's metal. */
function FaceGradient({ id, level }: { id: string; level: DivisionLevel }) {
  const metal = divisionPalette[level];
  return (
    <Defs>
      <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={metal.light} />
        <Stop offset="0.5" stopColor={metal.mid} />
        <Stop offset="1" stopColor={metal.dark} />
      </LinearGradient>
    </Defs>
  );
}

/**
 * A Division's badge without its word: the Stitched ball, with one panel per Division above Iron.
 * With no Division (Placement, or an Unranked Team) it is the empty ball, all dashed outlines.
 * Under 28 points it is the flat drawing. It is hidden from screen readers, so whatever shows it
 * says the Division.
 */
export function DivisionBall({ level, size }: { level: DivisionLevel | null; size: number }) {
  const face = useFaceId();
  const drawing = ballDrawing(size);
  const { ring, panels, pentagon, star } = divisionBall(level, drawing, `url(#${face})`);
  return (
    <Svg aria-hidden width={size} height={size} viewBox="0 0 100 100">
      {drawing === "full" ? <FaceGradient id={face} level={level ?? 1} /> : null}
      {ring ? <Circle cx={50} cy={50} r={48.5} fill={ring.fill} stroke={ring.stroke} strokeWidth={1.4} /> : null}
      {[...panels.flatMap((panel) => panel.shapes), ...pentagon, ...(star ? [star] : [])].map((shape, i) => (
        <Shape key={i} shape={shape} />
      ))}
    </Svg>
  );
}

/** One earned piece of the full drawing, where it sits on the ball and with nothing around it, so the Promotion can fly it in. */
export function BallPiece({ level, size, piece }: { level: DivisionLevel; size: number; piece: BallPieceName }) {
  const face = useFaceId();
  const { panels, pentagon } = divisionBall(level, "full", `url(#${face})`);
  const shapes = piece === "pentagon" ? pentagon : panels[piece]!.shapes;
  return (
    <Svg aria-hidden width={size} height={size} viewBox="0 0 100 100">
      <FaceGradient id={face} level={level} />
      {shapes.map((shape, i) => (
        <Shape key={i} shape={shape} />
      ))}
    </Svg>
  );
}
