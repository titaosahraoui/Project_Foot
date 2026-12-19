import { colors, stadium } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { crestColors, crestGradientId, teamInitials } from "../../lib/crest";
import { FONT } from "../../theme/font-names";

/**
 * A Team's mark: initials on a crest coloured from the Team's id, never lime. Each crest has its
 * own gradient id, so a Team drawn on two mounted screens keeps its colour on web. It is hidden
 * from screen readers: the name is read beside it.
 */
export function Crest({ teamId, name, size = 40 }: { teamId: string; name: string; size?: number }) {
  const [top, bottom] = crestColors(teamId);
  const gid = crestGradientId(teamId, React.useId());
  const height = size * 1.12;
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={{ width: size, height }}>
      <Svg width={size} height={height} viewBox="0 0 40 45">
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={top} />
            <Stop offset="1" stopColor={bottom} />
          </LinearGradient>
        </Defs>
        <Path
          d="M20 1.5 L37 7 V21 C37 32 29.5 39.5 20 43.5 C10.5 39.5 3 32 3 21 V7 Z"
          fill={`url(#${gid})`}
          stroke={stadium.crestStroke}
          strokeWidth={1.2}
        />
      </Svg>
      <View
        style={{ position: "absolute", top: 0, bottom: size * 0.08, left: 0, right: 0, alignItems: "center", justifyContent: "center" }}
      >
        <Text
          allowFontScaling={false}
          style={{ fontFamily: FONT.heading, fontSize: size * 0.42, color: colors.textPrimary, letterSpacing: 0.5 }}
        >
          {teamInitials(name)}
        </Text>
      </View>
    </View>
  );
}
