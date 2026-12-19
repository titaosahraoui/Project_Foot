/** PROTOTYPE: the stadium at night. A dark backdrop with floodlight glows at the top. Throwaway. */
import { colors } from "@footconnect/ui";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, Line, RadialGradient, Rect, Stop } from "react-native-svg";

export function StadiumBackdrop({ lines = false }: { lines?: boolean }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgBase }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="flood-l" cx="12%" cy="-4%" rx="70%" ry="38%">
            <Stop offset="0" stopColor="#d9ffd0" stopOpacity="0.16" />
            <Stop offset="0.45" stopColor="#9fd18a" stopOpacity="0.05" />
            <Stop offset="1" stopColor="#0A0F0A" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="flood-r" cx="92%" cy="-6%" rx="60%" ry="32%">
            <Stop offset="0" stopColor="#e8fff0" stopOpacity="0.12" />
            <Stop offset="1" stopColor="#0A0F0A" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="turf" cx="50%" cy="110%" rx="90%" ry="40%">
            <Stop offset="0" stopColor="#1f3a12" stopOpacity="0.35" />
            <Stop offset="1" stopColor="#0A0F0A" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#turf)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#flood-l)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#flood-r)" />
        {lines ? (
          <>
            <Line x1="0" y1="62%" x2="100%" y2="62%" stroke="rgba(255,255,255,0.035)" strokeWidth={1} />
            <Line x1="50%" y1="62%" x2="50%" y2="100%" stroke="rgba(255,255,255,0.035)" strokeWidth={1} />
          </>
        ) : null}
      </Svg>
    </View>
  );
}
