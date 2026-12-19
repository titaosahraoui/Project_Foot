import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text } from "react-native";
import Animated, { useReducedMotion, ZoomIn } from "react-native-reanimated";
import { FONT } from "../../theme/font-names";

/**
 * A count on the corner of an icon: a tab, or the bell. It pops when its count changes (the key
 * is the text) and not at all with Reduce Motion. It is hidden from screen readers; the count
 * is part of its parent's accessible name. `onLime` swaps its colours for the selected tab.
 */
export function Badge({
  text,
  onLime = false,
  top = -5,
  right = -11,
}: {
  text?: string | number | null;
  onLime?: boolean;
  top?: number;
  right?: number;
}) {
  const reduce = useReducedMotion();
  if (text === undefined || text === null) return null;
  return (
    <Animated.View
      key={String(text)}
      entering={reduce ? undefined : ZoomIn.springify().damping(9)}
      aria-hidden
      style={{
        position: "absolute",
        top,
        right,
        minWidth: 18,
        height: 18,
        borderRadius: 9,
        paddingHorizontal: 4,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: onLime ? colors.bgBase : colors.brand,
        borderWidth: 2,
        borderColor: onLime ? colors.brand : colors.bgBase,
      }}
    >
      <Text
        allowFontScaling={false}
        style={{ fontFamily: FONT.sansBold, fontSize: 10, color: onLime ? colors.brand : colors.textOnLime }}
      >
        {text}
      </Text>
    </Animated.View>
  );
}
