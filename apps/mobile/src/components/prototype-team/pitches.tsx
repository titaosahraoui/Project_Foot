/**
 * PROTOTYPE: the Lineup drawn as a pitch at night. Two drawings:
 *  - FlatPitch: seen from above, with mown stripes and a floodlight glow (variants A and C)
 *  - TiltedPitch: seen from the stands, in perspective, like a game's lineup reveal (variant B)
 * Both are decorative: each card on them carries its own label.
 */
import * as React from "react";
import { View, type LayoutChangeEvent } from "react-native";
import Svg, { Defs, Ellipse, Line, Polygon, RadialGradient, Rect, Stop, Circle } from "react-native-svg";

const LINE = "rgba(255,255,255,0.22)";

export function FlatPitch({ children, aspect = 0.78 }: { children: React.ReactNode; aspect?: number }) {
  return (
    <View
      style={{
        width: "100%",
        aspectRatio: aspect,
        borderRadius: 20,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.12)",
        backgroundColor: "#0f2a14",
        shadowColor: "#000",
        shadowOpacity: 0.6,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 12 },
      }}
    >
      <Svg aria-hidden width="100%" height="100%" viewBox="0 0 300 420" preserveAspectRatio="none" style={{ position: "absolute" }}>
        <Defs>
          <RadialGradient id="flat-flood" cx="50%" cy="0%" rx="80%" ry="60%">
            <Stop offset="0" stopColor="#e8ffd8" stopOpacity="0.22" />
            <Stop offset="1" stopColor="#0A0F0A" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="flat-vignette" cx="50%" cy="50%" rx="75%" ry="70%">
            <Stop offset="0.6" stopColor="#000" stopOpacity="0" />
            <Stop offset="1" stopColor="#000" stopOpacity="0.55" />
          </RadialGradient>
        </Defs>
        {Array.from({ length: 10 }, (_, i) => (
          <Rect key={i} x="0" y={i * 42} width="300" height="42" fill={i % 2 ? "#12321a" : "#0f2a14"} />
        ))}
        <Rect x="0" y="0" width="300" height="420" fill="url(#flat-flood)" />
        <Rect x="14" y="14" width="272" height="392" fill="none" stroke={LINE} strokeWidth={1.5} rx="4" />
        <Line x1="14" y1="210" x2="286" y2="210" stroke={LINE} strokeWidth={1.5} />
        <Circle cx="150" cy="210" r="40" fill="none" stroke={LINE} strokeWidth={1.5} />
        <Circle cx="150" cy="210" r="2.5" fill={LINE} />
        <Rect x="80" y="14" width="140" height="58" fill="none" stroke={LINE} strokeWidth={1.5} />
        <Rect x="80" y="348" width="140" height="58" fill="none" stroke={LINE} strokeWidth={1.5} />
        <Rect x="0" y="0" width="300" height="420" fill="url(#flat-vignette)" />
      </Svg>
      {children}
    </View>
  );
}

/**
 * Where a formation point (x, y in 0–100, y = 0 at the far goal) lands on the tilted pitch, and how
 * much it shrinks with distance.
 */
export function tiltPoint(x: number, y: number, w: number, h: number) {
  const t = y / 100;
  const scale = 0.6 + 0.4 * t;
  const px = w / 2 + (x / 100 - 0.5) * w * 0.94 * scale;
  const py = h * (0.03 + 0.94 * (0.72 * t + 0.28 * t * t));
  return { x: px, y: py, scale };
}

export function TiltedPitch({
  height,
  children,
}: {
  height: number;
  children: (size: { w: number; h: number }) => React.ReactNode;
}) {
  const [w, setW] = React.useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const h = height;
  const p = (x: number, y: number) => {
    const q = tiltPoint(x, y, w, h);
    return `${q.x},${q.y}`;
  };
  const line = (x1: number, y1: number, x2: number, y2: number, key: string) => {
    const a = tiltPoint(x1, y1, w, h);
    const b = tiltPoint(x2, y2, w, h);
    return <Line key={key} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={LINE} strokeWidth={1.4} />;
  };
  const centre = tiltPoint(50, 50, w, h);
  const bands = 8;

  return (
    <View onLayout={onLayout} style={{ width: "100%", height: h }}>
      {w > 0 ? (
        <>
          <Svg aria-hidden width={w} height={h} style={{ position: "absolute" }}>
            <Defs>
              <RadialGradient id="tilt-flood" cx="50%" cy="-10%" rx="70%" ry="70%">
                <Stop offset="0" stopColor="#eaffdc" stopOpacity="0.28" />
                <Stop offset="1" stopColor="#0A0F0A" stopOpacity="0" />
              </RadialGradient>
            </Defs>
            {Array.from({ length: bands }, (_, i) => {
              const y0 = (i / bands) * 100;
              const y1 = ((i + 1) / bands) * 100;
              return (
                <Polygon
                  key={i}
                  points={`${p(0, y0)} ${p(100, y0)} ${p(100, y1)} ${p(0, y1)}`}
                  fill={i % 2 ? "#12341b" : "#0e2a15"}
                />
              );
            })}
            <Rect x="0" y="0" width={w} height={h} fill="url(#tilt-flood)" />
            <Polygon points={`${p(3, 2)} ${p(97, 2)} ${p(97, 98)} ${p(3, 98)}`} fill="none" stroke={LINE} strokeWidth={1.6} />
            {line(3, 50, 97, 50, "half")}
            <Ellipse cx={centre.x} cy={centre.y} rx={w * 0.13 * centre.scale} ry={h * 0.07} fill="none" stroke={LINE} strokeWidth={1.4} />
            {line(27, 2, 27, 16, "b1")}
            {line(73, 2, 73, 16, "b2")}
            {line(27, 16, 73, 16, "b3")}
            {line(27, 98, 27, 84, "b4")}
            {line(73, 98, 73, 84, "b5")}
            {line(27, 84, 73, 84, "b6")}
          </Svg>
          {children({ w, h })}
        </>
      ) : null}
    </View>
  );
}
