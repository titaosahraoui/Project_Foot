import type { DivisionLevel } from "@footconnect/shared";
import { divisionPalette, stadium } from "@footconnect/ui";
import { LinearGradient } from "expo-linear-gradient";
import * as React from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { backOut, easeIn, easeOut, elapsedPart } from "../../lib/promotion-timeline";

/*
 * The light around a new badge. On iOS a change inside an SVG repaints the whole drawing, so each
 * one is drawn once and only its wrapper moves, with the Promotion's clock.
 */

export type Clock = SharedValue<number>;

const useSvgId = () => `promotion-${React.useId().replace(/[^A-Za-z0-9_-]/g, "")}`;

/** A square of `size` points on the middle of its parent. */
const centred = (size: number): ViewStyle => ({
  position: "absolute",
  left: "50%",
  top: "50%",
  width: size,
  height: size,
  marginLeft: -size / 2,
  marginTop: -size / 2,
});

/** The soft light behind the badge, in its metal. It rises at the last landing, then stays, dimmer. */
export function Glow({ clock, landed, level, size }: { clock: Clock; landed: number; level: DivisionLevel; size: number }) {
  const id = useSvgId();
  const metal = divisionPalette[level];
  const style = useAnimatedStyle(() => {
    const up = easeOut(elapsedPart(clock.value, landed - 60, landed + 160));
    return {
      opacity: up * (1 - 0.45 * elapsedPart(clock.value, landed + 200, landed + 1100)),
      transform: [{ scale: 0.6 + 0.4 * up }],
    };
  });
  return (
    <Animated.View style={[centred(size), style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={metal.light} stopOpacity="0.5" />
            <Stop offset="0.55" stopColor={metal.mid} stopOpacity="0.16" />
            <Stop offset="1" stopColor={metal.mid} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

function beamsPath(count: number, size: number): string {
  const r = size / 2;
  const point = (angle: number) => `${(r + r * Math.cos(angle)).toFixed(1)} ${(r + r * Math.sin(angle)).toFixed(1)}`;
  return Array.from({ length: count }, (_, i) => {
    const middle = (i / count) * Math.PI * 2;
    const half = (Math.PI / count) * (i % 2 ? 0.34 : 0.56);
    return `M${r} ${r} L${point(middle - half)} L${point(middle + half)} Z`;
  }).join(" ");
}

/** Floodlight beams, from Gold up. They turn a little as they open, then hold still. */
export function Beams({ clock, landed, level, size }: { clock: Clock; landed: number; level: DivisionLevel; size: number }) {
  const id = useSvgId();
  const style = useAnimatedStyle(() => {
    const open = easeOut(elapsedPart(clock.value, landed, landed + 1100));
    return {
      opacity:
        easeOut(elapsedPart(clock.value, landed, landed + 180)) *
        (1 - 0.5 * elapsedPart(clock.value, landed + 300, landed + 1200)),
      transform: [{ rotate: `${-14 + 14 * open}deg` }, { scale: 0.55 + 0.45 * open }],
    };
  });
  if (level < 4) return null;
  const { light } = divisionPalette[level];
  return (
    <Animated.View style={[centred(size), style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={size / 2} cy={size / 2} r={size / 2}>
            <Stop offset="0.2" stopColor={light} stopOpacity="0.34" />
            <Stop offset="1" stopColor={light} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Path d={beamsPath(level === 6 ? 16 : 10, size)} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

interface SparkView {
  at: number;
  lifeMs: number;
  /** Radians. */
  angle: number;
  reach: number;
  size: number;
  color: string;
}

function Spark({ clock, spark }: { clock: Clock; spark: SparkView }) {
  const { at, lifeMs, angle, reach, size, color } = spark;
  const style = useAnimatedStyle(() => {
    const p = elapsedPart(clock.value, at, at + lifeMs);
    const distance = reach * (0.42 + 0.58 * easeOut(p));
    return {
      opacity: p <= 0 || p >= 1 ? 0 : 1 - easeIn(p),
      transform: [
        { translateX: Math.cos(angle) * distance },
        // They fall a little as they fly.
        { translateY: Math.sin(angle) * distance + 26 * p * p },
        { rotate: `${angle + Math.PI / 2}rad` },
        { scaleY: 1 + 1.8 * (1 - p) },
      ],
    };
  });
  return <Animated.View style={[centred(size), { borderRadius: size / 2, backgroundColor: color }, style]} />;
}

function burst(level: DivisionLevel, { at, count, reach }: { at: number; count: number; reach: number }): SparkView[] {
  const metal = divisionPalette[level];
  const metals = [metal.highlight, metal.light, metal.mid];
  // Uneven on purpose, but the same every time.
  return Array.from({ length: count }, (_, i) => ({
    at,
    lifeMs: 620 + ((i * 11) % 5) * 70,
    angle: ((i + (i % 3) * 0.22) / count) * Math.PI * 2,
    reach: reach * (0.62 + 0.13 * ((i * 7) % 4)),
    size: 4 + ((i * 5) % 3) * 1.5,
    color: metals[i % 3]!,
  }));
}

/** One burst at the last landing, with more sparks the higher the Division. Diamond gets a second. */
export function Sparks({ clock, landed, level, size }: { clock: Clock; landed: number; level: DivisionLevel; size: number }) {
  const sparks = burst(level, { at: landed, count: 8 + level * 3, reach: size });
  if (level === 6) sparks.push(...burst(level, { at: landed + 260, count: 14, reach: size * 1.25 }));
  return sparks.map((spark, i) => <Spark key={i} clock={clock} spark={spark} />);
}

/** A band of light that crosses the badge once. */
export function Shine({ clock, at, size }: { clock: Clock; at: number; size: number }) {
  const style = useAnimatedStyle(() => {
    const p = elapsedPart(clock.value, at, at + 620);
    return {
      opacity: p <= 0 || p >= 1 ? 0 : 1,
      transform: [{ translateX: -size + 2 * size * p }, { rotate: "24deg" }],
    };
  });
  return (
    <View style={{ position: "absolute", width: size, height: size, borderRadius: size / 2, overflow: "hidden" }}>
      <Animated.View
        style={[{ position: "absolute", left: size * 0.34, top: -size * 0.25, width: size * 0.32, height: size * 1.5 }, style]}
      >
        <LinearGradient
          colors={[stadium.badgeShineEdge, stadium.badgeShine, stadium.badgeShineEdge]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ flex: 1 }}
        />
      </Animated.View>
    </View>
  );
}

/** Its content rises into place at `at`. */
export function Rise({
  clock,
  at,
  style,
  children,
}: {
  clock: Clock;
  at: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const animated = useAnimatedStyle(() => {
    const p = elapsedPart(clock.value, at, at + 300);
    return { opacity: easeOut(p), transform: [{ translateY: 22 * (1 - backOut(p)) }] };
  });
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}
