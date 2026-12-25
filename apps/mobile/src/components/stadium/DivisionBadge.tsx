import { divisionName, type DivisionLevel } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { Text, View } from "react-native";
import { divisionLabel } from "../../lib/division-words";
import { FONT } from "../../theme/font-names";
import { DivisionBall } from "./DivisionBall";

/** The word's size in points, beside a number in a row. */
const WORD = 12;

/**
 * A Division as its small badge with its word, for a Player or a Team. The badge's panels carry the
 * level and its colour only follows; it is never lime. One item for a screen reader.
 *
 * A player card passes `size`, the word's size in points: its type scales with the pitch, not with the phone's text size.
 */
export function DivisionBadge({ level, size }: { level: DivisionLevel; size?: number }) {
  const onCard = size !== undefined;
  const fontSize = size ?? WORD;
  return (
    <View
      accessible
      accessibilityLabel={divisionLabel(level)}
      style={{ flexDirection: "row", alignItems: "center", gap: fontSize * 0.35 }}
    >
      <DivisionBall level={level} size={fontSize * 1.45} />
      <Text
        allowFontScaling={!onCard}
        numberOfLines={1}
        style={{ fontFamily: onCard ? FONT.heading : FONT.sansSemibold, fontSize, color: colors.textPrimary }}
      >
        {divisionName(level)}
      </Text>
    </View>
  );
}
