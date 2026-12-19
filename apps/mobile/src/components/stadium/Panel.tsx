import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View, type StyleProp, type ViewStyle } from "react-native";
import { FONT } from "../../theme/font-names";
import { raisedSurface } from "./raised";

/** A raised card: the surface under a form or a group of rows. With a title, it is a header for screen readers. */
export function Panel({
  title,
  children,
  style,
}: {
  title?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[raisedSurface, { padding: 18, gap: 14 }, style]}
    >
      {title ? (
        <Text
          accessibilityRole="header"
          style={{ fontFamily: FONT.heading, fontSize: 20, letterSpacing: 0.4, textTransform: "uppercase", color: colors.textPrimary }}
        >
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}
