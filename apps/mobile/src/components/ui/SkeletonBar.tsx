import { StyleSheet, View } from "react-native";
import { colors, radii, spacing } from "@footconnect/ui";

/** One grey placeholder line inside a loading skeleton. */
export function SkeletonBar({ width, height = 14 }: { width: `${number}%`; height?: number }) {
  return <View style={[styles.bar, { width, height }]} />;
}

const styles = StyleSheet.create({
  bar: { borderRadius: radii.sm, backgroundColor: colors.surface3, marginVertical: spacing.base },
});
