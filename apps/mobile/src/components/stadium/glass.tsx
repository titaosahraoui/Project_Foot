import { colors, stadium } from "@footconnect/ui";
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

/** Glass shows on iOS 26 and later only. Android, the web preview and older iOS get a dark see-through surface. */
export function glassAvailable(): boolean {
  if (Platform.OS !== "ios") return false;
  try {
    return isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
  } catch {
    return false;
  }
}

/** A surface that fills its parent: glass where it exists, a dark see-through layer elsewhere. */
export function GlassSurface({ radius = 0, style }: { radius?: number; style?: StyleProp<ViewStyle> }) {
  if (glassAvailable()) {
    return (
      <GlassView
        pointerEvents="none"
        glassEffectStyle="regular"
        colorScheme="dark"
        tintColor={stadium.glassTint}
        style={[StyleSheet.absoluteFill, { borderRadius: radius }, style]}
      />
    );
  }
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: radius,
          backgroundColor: stadium.barSurface,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.borderDefault,
        },
        style,
      ]}
    />
  );
}
