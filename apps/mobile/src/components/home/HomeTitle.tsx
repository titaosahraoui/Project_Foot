import { Crest } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";

/**
 * Home's top bar title: the Team's mark, its name, then its Elo and Rank and whether you captain it.
 * Play passes its own `title` ("Play"), with the Team's name in the details. It is the page's
 * header and reads as one item.
 */
function HomeTitle({
  team,
  details,
  title,
}: {
  team: { id: string; name: string };
  details: readonly string[];
  title?: string;
}) {
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={[title ?? team.name, ...details].join(", ")}
      style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
    >
      <Crest teamId={team.id} name={team.name} size={34} />
      <View style={{ flex: 1 }}>
        <Text
          numberOfLines={1}
          style={{ fontFamily: FONT.heading, fontSize: 21, lineHeight: 23, letterSpacing: 0.3, textTransform: "uppercase", color: colors.textPrimary }}
        >
          {title ?? team.name}
        </Text>
        <Text numberOfLines={1} style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
          {details.join("  ·  ")}
        </Text>
      </View>
    </View>
  );
}

export { HomeTitle };
