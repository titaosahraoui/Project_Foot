import type { DivisionLevel } from "@footconnect/shared";
import { divisionPalette } from "@footconnect/ui";
import * as React from "react";
import Svg, { Circle, Defs, LinearGradient, Polygon, Stop } from "react-native-svg";
import { ballDrawing, divisionBall, type BallShape } from "../../lib/division-ball";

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

/**
 * A Division's badge without its word: the Stitched ball, with one panel per Division above Iron.
 * With no Division (Placement, or an Unranked Team) it is the empty ball, all dashed outlines.
 * Under 28 points it is the flat drawing. It is hidden from screen readers, so whatever shows it
 * says the Division. Each one has its own gradient id, which on web is global to the page.
 */
export function DivisionBall({ level, size }: { level: DivisionLevel | null; size: number }) {
  const face = `division-face-${React.useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const drawing = ballDrawing(size);
  const { ring, panels, pentagon, star } = divisionBall(level, drawing, `url(#${face})`);
  const metal = divisionPalette[level ?? 1];
  return (
    <Svg aria-hidden width={size} height={size} viewBox="0 0 100 100">
      {drawing === "full" ? (
        <Defs>
          <LinearGradient id={face} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={metal.light} />
            <Stop offset="0.5" stopColor={metal.mid} />
            <Stop offset="1" stopColor={metal.dark} />
          </LinearGradient>
        </Defs>
      ) : null}
      {ring ? <Circle cx={50} cy={50} r={48.5} fill={ring.fill} stroke={ring.stroke} strokeWidth={1.4} /> : null}
      {[...panels.flatMap((panel) => panel.shapes), ...pentagon, ...(star ? [star] : [])].map((shape, i) => (
        <Shape key={i} shape={shape} />
      ))}
    </Svg>
  );
}
