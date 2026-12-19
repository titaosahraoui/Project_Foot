/** PROTOTYPE: motion and haptics helpers for the Spec 16 directions. Throwaway. */
import * as Haptics from "expo-haptics";
import * as React from "react";
import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** A light haptic tick. Silent on web, and if Expo Go or iOS settings refuse it. */
export function tick() {
  if (Platform.OS === "web") return;
  Haptics.selectionAsync().catch(() => undefined);
}

export function thud() {
  if (Platform.OS === "web") return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

/** Anything tappable: a small bounce when pressed. Reduce Motion turns the bounce off. */
export function PressBounce({
  style,
  children,
  scaleTo = 0.96,
  haptic = false,
  onPress,
  ...rest
}: Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  haptic?: boolean;
  children?: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        if (!reduce) scale.value = withSpring(scaleTo, { damping: 15, stiffness: 400 });
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, { damping: 12, stiffness: 300 });
        rest.onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic) tick();
        onPress?.(e);
      }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}

/**
 * A number that counts up from `from` to `to` once it's shown. With Reduce Motion it shows `to` at once.
 * Plain JS frames: cheap enough for a handful of numbers on one screen.
 */
export function useCountUp(to: number | null, { from, durationMs = 900 }: { from?: number; durationMs?: number } = {}) {
  const reduce = useReducedMotion();
  const [value, setValue] = React.useState<number | null>(to === null ? null : (from ?? to));
  React.useEffect(() => {
    if (to === null) return setValue(null);
    const start = from ?? Math.max(0, to - Math.max(20, Math.round(to * 0.08)));
    if (reduce || start === to) return setValue(to);
    let frame = 0;
    const t0 = Date.now();
    const step = () => {
      const p = Math.min(1, (Date.now() - t0) / durationMs);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(start + (to - start) * eased));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to, from, durationMs, reduce]);
  return value;
}
