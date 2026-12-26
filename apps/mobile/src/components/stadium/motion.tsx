import { cn } from "@/lib/utils";
import * as React from "react";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import {
  countUpFrom,
  countUpStart,
  countUpValue,
  entranceDelayMs,
  pressScale,
  pulseOpacity,
  springTarget,
} from "../../lib/motion-rules";

/** Moves a shared value to `value`: a spring normally, a jump with Reduce Motion. */
export function useSpringValue(value: number, config = { damping: 16, stiffness: 180, mass: 0.8 }) {
  const reduce = useReducedMotion();
  const shared = useSharedValue(value);
  React.useEffect(() => {
    const target = springTarget(value, reduce);
    shared.value = target.animated ? withSpring(target.value, config) : target.value;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduce, shared]);
  return shared;
}

/** Lets the screen it plays on show before the clock starts. */
const CLOCK_DELAY_MS = 150;

/**
 * One clock, in milliseconds from 0 to `endMs`, for a sequence whose every style is a function of
 * it. It runs once. `finish` puts it at its end, where a `still` one starts and stays: pass `still`
 * with Reduce Motion on.
 */
export function useClock(endMs: number, still: boolean) {
  const clock = useSharedValue(still ? endMs : 0);
  React.useEffect(() => {
    const target = springTarget(endMs, still);
    clock.value = target.animated
      ? withDelay(CLOCK_DELAY_MS, withTiming(target.value, { duration: endMs, easing: Easing.linear }))
      : target.value;
    return () => cancelAnimation(clock);
  }, [clock, endMs, still]);
  const finish = () => {
    clock.value = endMs;
  };
  return { clock, finish };
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Anything tappable: a small bounce when pressed. Reduce Motion turns the bounce off. */
export function PressBounce({
  style,
  children,
  scaleTo = 0.96,
  onPressIn,
  onPressOut,
  ...rest
}: Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle>; scaleTo?: number }) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const move = (pressed: boolean) => {
    const to = pressScale({ pressed, reduceMotion: reduce, scaleTo });
    scale.value = reduce ? to : withSpring(to, { damping: 14, stiffness: 360 });
  };
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        move(true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        move(false);
        onPressOut?.(e);
      }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}

/** A number that counts up to `to` once it is shown. With Reduce Motion it is `to` at once. */
export function useCountUp(
  to: number | null,
  { from, durationMs = 900 }: { from?: number; durationMs?: number } = {},
): number | null {
  const reduce = useReducedMotion();
  const [value, setValue] = React.useState<number | null>(() => countUpStart({ to, from, reduceMotion: reduce }));
  React.useEffect(() => {
    if (to === null) {
      setValue(null);
      return;
    }
    const start = from ?? countUpFrom(to);
    if (reduce || start === to) {
      setValue(to);
      return;
    }
    let frame = 0;
    const t0 = Date.now();
    const step = () => {
      const elapsedMs = Date.now() - t0;
      setValue(countUpValue({ from: start, to, elapsedMs, durationMs, reduceMotion: reduce }));
      if (elapsedMs < durationMs) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to, from, durationMs, reduce]);
  return value;
}

/** Content that slides in as its screen shows. `index` staggers a list. Nothing moves with Reduce Motion. */
export function Entrance({
  index = 0,
  style,
  children,
}: {
  index?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <Animated.View
      entering={reduce ? undefined : FadeInDown.duration(320).delay(entranceDelayMs(index, reduce))}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Springs its content in each time `trigger` changes (a Player chosen for a position), from a
 * little smaller to full size. Not on first show, and never with Reduce Motion.
 */
export function SpringIn({
  trigger,
  style,
  children,
}: {
  trigger: string;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const target = springTarget(1, reduce);
    if (!target.animated) return;
    scale.value = pressScale({ pressed: true, reduceMotion: reduce, scaleTo: 0.82 });
    scale.value = withSpring(target.value, { damping: 11, stiffness: 260, mass: 0.7 });
  }, [trigger, reduce, scale]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

function usePulseStyle(duration: number, minimum = 0) {
  const reduce = useReducedMotion();
  const opacity = useSharedValue(1);
  React.useEffect(() => {
    const pulse = pulseOpacity(reduce);
    opacity.value = pulse.animated
      ? withRepeat(
          withTiming(Math.max(minimum, pulse.to), { duration }),
          -1,
          true,
        )
      : pulse.from;
    return () => cancelAnimation(opacity);
  }, [reduce, opacity, duration, minimum]);
  return useAnimatedStyle(() => ({ opacity: opacity.value }));
}

/** Content that pulses, dimming and brightening, such as the LIVE dot. It holds still with Reduce Motion. */
export function Pulse({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const animated = usePulseStyle(700);
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** Match the kit's loading pulse without passing web dependencies to native Reanimated. */
export function Skeleton({ className }: { className?: string }) {
  const animated = usePulseStyle(1000, 0.5);
  return (
    <Animated.View
      className={cn("bg-secondary dark:bg-muted rounded-md", className)}
      style={animated}
    />
  );
}
