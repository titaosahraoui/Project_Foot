import { colors, stadium } from "@footconnect/ui";
import * as React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";

/** The stadium at night: the dark base with floodlight glows at the top and turf at the bottom. Behind every screen. */
export function Backdrop() {
  const id = React.useId().replace(/[^A-Za-z0-9_-]/g, "");
  return (
    <View
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgBase }]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={`${id}-l`} cx="12%" cy="-4%" rx="70%" ry="38%">
            <Stop offset="0" stopColor={stadium.floodlightLeft} stopOpacity="0.16" />
            <Stop offset="0.45" stopColor={stadium.floodlightLeftSoft} stopOpacity="0.05" />
            <Stop offset="1" stopColor={colors.bgBase} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={`${id}-r`} cx="92%" cy="-6%" rx="60%" ry="32%">
            <Stop offset="0" stopColor={stadium.floodlightRight} stopOpacity="0.12" />
            <Stop offset="1" stopColor={colors.bgBase} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={`${id}-t`} cx="50%" cy="110%" rx="90%" ry="40%">
            <Stop offset="0" stopColor={stadium.turf} stopOpacity="0.35" />
            <Stop offset="1" stopColor={colors.bgBase} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}-t)`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}-l)`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}-r)`} />
      </Svg>
    </View>
  );
}
