import { Icon } from "@/components/ui/icon";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";

/** One fact of a page: an icon, what it is, its value and, at most, a line about it. Reads as one item. */
export function Fact({
  icon,
  label,
  value,
  detail,
}: {
  icon: React.ComponentProps<typeof Icon>["as"];
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <View
      accessible
      accessibilityLabel={[`${label}: ${value}`, detail].filter(Boolean).join(". ")}
      style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}
    >
      <Icon as={icon} aria-hidden color={colors.textSecondary} size={18} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: colors.textMuted }}>
          {label}
        </Text>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 15, lineHeight: 21, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{value}</Text>
        {detail ? (
          <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>{detail}</Text>
        ) : null}
      </View>
    </View>
  );
}
