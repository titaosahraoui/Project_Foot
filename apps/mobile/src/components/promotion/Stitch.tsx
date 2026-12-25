import { BallPiece, DivisionBall } from "@/components/stadium";
import type { DivisionLevel } from "@footconnect/shared";
import { stadium } from "@footconnect/ui";
import * as React from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import {
  bump,
  easeIn,
  easeInOut,
  easeOut,
  elapsedPart,
  FLIGHT_MS,
  landingPieces,
  promotionTimeline,
  type BallPieceName,
} from "../../lib/promotion-timeline";
import { Beams, Glow, Shine, Sparks, type Clock } from "./effects";

const SPREAD_MS = 460;

/** The way a panel points from the middle of the ball, in degrees, clockwise from the right. */
const pointing = (panel: number) => -54 + panel * 72;

/** One piece, from outside the ball to its seam. The pentagon drops straight in. */
function FlyingPiece({ clock, at, piece, level, size }: { clock: Clock; at: number; piece: BallPieceName; level: DivisionLevel; size: number }) {
  const angle = piece === "pentagon" ? null : (pointing(piece) * Math.PI) / 180;
  const dx = angle === null ? 0 : Math.cos(angle);
  const dy = angle === null ? 0 : Math.sin(angle);
  const style = useAnimatedStyle(() => {
    const away = 1 - easeIn(elapsedPart(clock.value, at - FLIGHT_MS, at));
    // Pushed in a touch too far on contact, then back out to its seam.
    const press = 0.03 * bump(elapsedPart(clock.value, at, at + 200));
    return {
      opacity: elapsedPart(clock.value, at - FLIGHT_MS, at - FLIGHT_MS + 90),
      transform: [
        { translateX: dx * size * (0.95 * away - press) },
        { translateY: dy * size * (0.95 * away - press) },
        { rotate: `${away * 70}deg` },
        { scale: 1 + away * 1.3 },
      ],
    };
  });
  return (
    <Animated.View style={[{ position: "absolute", left: 0, top: 0 }, style]}>
      <BallPiece level={level} size={size} piece={piece} />
    </Animated.View>
  );
}

/** The new badge, uncovered along `angle` degrees behind a seam of light. */
function SpreadingMetal({ clock, from, angle, level, size }: { clock: Clock; from: number; angle: number; level: DivisionLevel; size: number }) {
  // The cover turns with the angle, so it is wider than the ball. It slides one way and the ball
  // inside it the other, which leaves the ball where it is.
  const box = size * 1.5;
  const pad = (box - size) / 2;
  const cover = useAnimatedStyle(() => ({
    transform: [{ translateX: -box * (1 - easeInOut(elapsedPart(clock.value, from, from + SPREAD_MS))) }],
  }));
  const ball = useAnimatedStyle(() => ({
    transform: [{ translateX: box * (1 - easeInOut(elapsedPart(clock.value, from, from + SPREAD_MS))) }],
  }));
  const seam = useAnimatedStyle(() => {
    const p = elapsedPart(clock.value, from, from + SPREAD_MS);
    // As long as the ball is wide where the seam crosses it, so it never sticks out.
    const x = (easeInOut(p) * box - box / 2) / (size * 0.48);
    return { opacity: 0.9 * bump(p), transform: [{ scaleY: Math.sqrt(Math.max(0, 1 - x * x)) }] };
  });
  return (
    <View style={{ position: "absolute", left: -pad, top: -pad, width: box, height: box, transform: [{ rotate: `${angle}deg` }] }}>
      <Animated.View style={[{ width: box, height: box, overflow: "hidden" }, cover]}>
        <Animated.View style={[{ width: box, height: box }, ball]}>
          <View style={{ position: "absolute", left: pad, top: pad, transform: [{ rotate: `${-angle}deg` }] }}>
            <DivisionBall level={level} size={size} />
          </View>
        </Animated.View>
        <Animated.View
          style={[{ position: "absolute", right: 0, top: pad, width: 3, height: size, backgroundColor: stadium.badgeSeam }, seam]}
        />
      </Animated.View>
    </View>
  );
}

/**
 * The stitch: the new panels fly in and are stitched on, then their metal spreads over the whole
 * ball. A first Division starts from the empty ball, and its pentagon lands first. Only the finish
 * grows with the Division.
 */
export const Stitch = React.memo(function Stitch({
  clock,
  from,
  to,
  size,
}: {
  clock: Clock;
  from: DivisionLevel | null;
  to: DivisionLevel;
  size: number;
}) {
  const { lands, landed } = React.useMemo(() => promotionTimeline({ from, to }), [from, to]);
  const pieces = landingPieces({ from, to });
  const last = pieces[pieces.length - 1]!;
  const spread = landed + 40;
  const whole = useAnimatedStyle(() => {
    const now = clock.value;
    let hit = 0;
    for (const at of lands) hit += bump(elapsedPart(now, at, at + 170));
    const grown = 0.94 + 0.06 * easeOut(elapsedPart(now, 0, 400));
    const pop = 0.1 * bump(elapsedPart(now, landed + 120, landed + 520));
    return { transform: [{ scale: grown * (1 - 0.055 * Math.min(1, hit)) + pop }] };
  });
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      <Glow clock={clock} landed={landed} level={to} size={size * 2.1} />
      <Beams clock={clock} landed={landed} level={to} size={size * 2.3} />
      <Animated.View style={[{ width: size, height: size }, whole]}>
        <DivisionBall level={from} size={size} />
        {pieces.map((piece, i) => (
          <FlyingPiece key={piece} clock={clock} at={lands[i]!} piece={piece} level={to} size={size} />
        ))}
        {/* It runs from the piece that just landed across to the far side. */}
        <SpreadingMetal clock={clock} from={spread} angle={last === "pentagon" ? 90 : pointing(last) + 180} level={to} size={size} />
        <Shine clock={clock} at={spread + SPREAD_MS + 20} size={size} />
      </Animated.View>
      <Sparks clock={clock} landed={landed} level={to} size={size} />
    </View>
  );
});
