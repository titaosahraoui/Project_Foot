import type { RecommendedTeamSummary } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { level, levelGap } from "../../lib/strength-words";
import { FONT } from "../../theme/font-names";

/**
 * The number that leads a Team's row or tile: its Strength, the word under it and the gap to yours
 * ("40 above you"). Team Elo stands in against an API that sends no Strength. The row that holds it
 * is the accessible item, and reads it out with `levelLabel`.
 */
function LevelNumber({
  team,
  yourLevel = null,
  size = 24,
  align = "flex-end",
}: {
  team: RecommendedTeamSummary;
  /** Your Team's side of the gap. Null leaves the gap out. */
  yourLevel?: number | null;
  size?: number;
  align?: "flex-end" | "center";
}) {
  const { value, unit } = level(team);
  const gap = levelGap(yourLevel, value);
  return (
    <View style={{ alignItems: align, gap: 1 }}>
      <Text
        allowFontScaling={false}
        style={{ fontFamily: FONT.heading, fontSize: size, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
      >
        {value}
      </Text>
      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, color: colors.textMuted }}>{unit}</Text>
      {gap ? (
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
          {gap}
        </Text>
      ) : null}
    </View>
  );
}

export { LevelNumber };
