/** PROTOTYPE (map #250, ticket #252). One badge. Under 28 points it uses the simplified drawing. */
import type { DivisionLevel } from "@footconnect/shared";
import * as React from "react";
import { View } from "react-native";
import { SvgXml } from "react-native-svg";
import { badgeSvg, type Direction } from "./art";

export function BadgeArt({ direction, level, size }: { direction: Direction; level: DivisionLevel; size: number }) {
  const id = `b${React.useId().replace(/[^A-Za-z0-9]/g, "")}`;
  const xml = React.useMemo(() => badgeSvg(direction, level, id, size < 28), [direction, level, id, size]);
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      <SvgXml xml={xml} width={size} height={size} />
    </View>
  );
}
