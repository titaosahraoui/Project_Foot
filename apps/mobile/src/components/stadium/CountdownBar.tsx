import { colors, stadium } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { countdownState } from "../../lib/countdown";
import { FONT } from "../../theme/font-names";
import { useSpringValue } from "./motion";

/**
 * A deadline that drains: the bar shrinks with the time left and turns amber in its last fifth.
 * `label` is the words ("Answer within 5 h"); the bar itself is hidden from screen readers.
 */
export function CountdownBar({ remainingMs, totalMs, label }: { remainingMs: number; totalMs: number; label: string }) {
  const { fill, urgent } = countdownState({ remainingMs, totalMs });
  const width = useSpringValue(fill, { damping: 20, stiffness: 120, mass: 1 });
  const style = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, width.value)) * 100}%` }));
  const tint = urgent ? colors.warning : colors.textSecondary;
  return (
    <View accessible accessibilityLabel={label} style={{ gap: 6 }}>
      <View aria-hidden style={{ height: 6, borderRadius: 3, overflow: "hidden", backgroundColor: stadium.fillTrack }}>
        <Animated.View style={[{ height: 6, borderRadius: 3, backgroundColor: urgent ? colors.warning : colors.textSecondary }, style]} />
      </View>
      <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: tint }}>{label}</Text>
    </View>
  );
}
