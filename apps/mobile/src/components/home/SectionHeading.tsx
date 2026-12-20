import { colors } from "@footconnect/ui";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";

/** A section's heading on Home in the Stadium direction: Barlow capitals, with an optional count beside it. */
function SectionHeading({ children, count }: { children: string; count?: number }) {
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={count === undefined ? children : `${children}, ${count}`}
      style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}
    >
      <Text style={{ fontFamily: FONT.heading, fontSize: 22, letterSpacing: 0.4, textTransform: "uppercase", color: colors.textPrimary }}>
        {children}
      </Text>
      {count !== undefined ? (
        <Text style={{ fontFamily: FONT.heading, fontSize: 22, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
          {count}
        </Text>
      ) : null}
    </View>
  );
}

export { SectionHeading };
