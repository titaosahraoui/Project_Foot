/** PROTOTYPE (#253). What the three versions share: drawings that never repaint, only move. */
import type { DivisionLevel } from "@footconnect/shared";
import * as React from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import Svg, { Defs, Path, RadialGradient, Rect, Stop, SvgXml } from "react-native-svg";
import { ball, METAL, type BallParts } from "../prototype-badges/art";
import { backOut, bump, easeIn, easeOut, part } from "./timeline";

export type Clock = SharedValue<number>;

const useId = () => `p${React.useId().replace(/[^A-Za-z0-9]/g, "")}`;

export const Ball = React.memo(function Ball({ level, size, panels, core, base }: { level: DivisionLevel; size: number } & BallParts) {
  const id = useId();
  const key = panels?.join(",");
  const xml = React.useMemo(
    () => ball(level, id, false, { panels, core, base }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [level, id, key, core, base],
  );
  return <SvgXml xml={xml} width={size} height={size} />;
});

/** The soft light behind the badge, in its metal. Rises at the landing and stays, dimmer. */
export function Glow({ t, land, level, size }: { t: Clock; land: number; level: DivisionLevel; size: number }) {
  const id = useId();
  const style = useAnimatedStyle(() => {
    const up = easeOut(part(t.value, land - 60, land + 160));
    return { opacity: up * (1 - 0.45 * part(t.value, land + 200, land + 1100)), transform: [{ scale: 0.6 + 0.4 * up }] };
  });
  return (
    <Animated.View style={[styles.centre, { width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 }, style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={METAL[level].light} stopOpacity="0.5" />
            <Stop offset="0.55" stopColor={METAL[level].mid} stopOpacity="0.16" />
            <Stop offset="1" stopColor={METAL[level].mid} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/** Floodlight beams, from Gold up. They turn a little as they open, then hold still. */
export function Rays({ t, land, level, size }: { t: Clock; land: number; level: DivisionLevel; size: number }) {
  const id = useId();
  const count = level === 6 ? 16 : 10;
  const d = React.useMemo(() => {
    const r = size / 2;
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      const w = (Math.PI / count) * (i % 2 ? 0.34 : 0.56);
      const p = (x: number) => `${(r + r * Math.cos(x)).toFixed(1)} ${(r + r * Math.sin(x)).toFixed(1)}`;
      return `M${r} ${r} L${p(a - w)} L${p(a + w)} Z`;
    }).join(" ");
  }, [count, size]);
  const style = useAnimatedStyle(() => {
    const open = easeOut(part(t.value, land, land + 1100));
    return {
      opacity: easeOut(part(t.value, land, land + 180)) * (1 - 0.5 * part(t.value, land + 300, land + 1200)),
      transform: [{ rotate: `${-14 + 14 * open}deg` }, { scale: 0.55 + 0.45 * open }],
    };
  });
  if (level < 4) return null;
  return (
    <Animated.View style={[styles.centre, { width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 }, style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={size / 2} cy={size / 2} r={size / 2}>
            <Stop offset="0.2" stopColor={METAL[level].light} stopOpacity="0.34" />
            <Stop offset="1" stopColor={METAL[level].light} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Path d={d} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

function Spark({ t, at, angle, reach, color, size, life }: { t: Clock; at: number; angle: number; reach: number; color: string; size: number; life: number }) {
  const style = useAnimatedStyle(() => {
    const p = part(t.value, at, at + life);
    const d = reach * (0.42 + 0.58 * easeOut(p));
    return {
      opacity: p <= 0 || p >= 1 ? 0 : 1 - easeIn(p),
      transform: [
        { translateX: Math.cos(angle) * d },
        { translateY: Math.sin(angle) * d + 26 * p * p },
        { rotate: `${angle + Math.PI / 2}rad` },
        { scaleY: 1 + 1.8 * (1 - p) },
      ],
    };
  });
  return <Animated.View style={[styles.centre, { width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, borderRadius: size / 2, backgroundColor: color }, style]} />;
}

/** One burst at the landing: more sparks the higher the Division. Diamond gets a second ring. */
export function Burst({ t, land, level, size }: { t: Clock; land: number; level: DivisionLevel; size: number }) {
  const m = METAL[level];
  const count = 8 + level * 3;
  const sparks = Array.from({ length: count }, (_, i) => ({ at: land, i, n: count, k: 1 }));
  if (level === 6) sparks.push(...Array.from({ length: 14 }, (_, i) => ({ at: land + 260, i, n: 14, k: 1.25 })));
  return sparks.map(({ at, i, n, k }) => (
    <Spark
      key={`${at}-${i}`}
      t={t}
      at={at}
      angle={((i + (i % 3) * 0.22) / n) * Math.PI * 2}
      reach={size * k * (0.62 + 0.13 * ((i * 7) % 4))}
      color={[m.hi, m.light, m.mid][i % 3]!}
      size={4 + ((i * 5) % 3) * 1.5}
      life={620 + ((i * 11) % 5) * 70}
    />
  ));
}

/** One white flash in the badge's own shape. Never more than one, so it's safe for photosensitivity. */
export function Flash({ t, at, size, peak = 0.85 }: { t: Clock; at: number; size: number; peak?: number }) {
  const style = useAnimatedStyle(() => ({ opacity: peak * bump(part(t.value, at - 70, at + 230)) }));
  return <Animated.View style={[{ position: "absolute", width: size, height: size, borderRadius: size / 2, backgroundColor: "#fff" }, style]} />;
}

/** A band of light that crosses the badge once. */
export function Shine({ t, at, size }: { t: Clock; at: number; size: number }) {
  const style = useAnimatedStyle(() => {
    const p = part(t.value, at, at + 620);
    return { opacity: p <= 0 || p >= 1 ? 0 : 1, transform: [{ translateX: -size + 2 * size * p }, { rotate: "24deg" }] };
  });
  return (
    <View style={{ position: "absolute", width: size, height: size, borderRadius: size / 2, overflow: "hidden" }}>
      <Animated.View style={[{ position: "absolute", left: size * 0.36, top: -size * 0.25, height: size * 1.5, flexDirection: "row" }, style]}>
        {[0.12, 0.3, 0.5, 0.3, 0.12].map((o, i) => <View key={i} style={{ width: size * 0.055, backgroundColor: "#fff", opacity: o }} />)}
      </Animated.View>
    </View>
  );
}

/** Its content rises into place at `at`. */
export function Rise({ t, at, children, style }: { t: Clock; at: number; children: React.ReactNode; style?: object }) {
  const animated = useAnimatedStyle(() => {
    const p = part(t.value, at, at + 300);
    return { opacity: easeOut(p), transform: [{ translateY: 22 * (1 - backOut(p)) }] };
  });
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

export const styles = StyleSheet.create({ centre: { position: "absolute", left: "50%", top: "50%" } });
