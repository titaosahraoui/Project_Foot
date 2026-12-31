import { Crest, PressBounce } from "@/components/stadium";
import type { TournamentTeam } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";
import { youBand, YouTag } from "../leaderboard";

/**
 * A Team in a tournament: its crest and name, and YOU on the viewer's. It opens the Team page. A
 * group's table adds the place before it, and the record and points under and beside it. One item.
 * The name has its own line, so it stays whole at the largest text size.
 */
export function TeamRow({
  team,
  isViewer,
  label,
  place,
  points,
  lines = [],
  onPress,
}: {
  team: TournamentTeam;
  isViewer: boolean;
  label: string;
  place?: number;
  points?: number;
  lines?: readonly string[];
  onPress: () => void;
}) {
  const number = { fontFamily: FONT.heading, color: colors.textPrimary, fontVariant: ["tabular-nums"] } as const;
  return (
    <PressBounce
      role="button"
      accessibilityLabel={label}
      accessibilityHint="Opens the Team"
      onPress={onPress}
      scaleTo={0.98}
      style={[
        { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 14 },
        isViewer && youBand(team.id),
      ]}
    >
      {place === undefined ? null : (
        <Text maxFontSizeMultiplier={2} style={[number, { minWidth: 16, textAlign: "center", fontSize: 20 }]}>
          {place}
        </Text>
      )}
      <Crest teamId={team.id} name={team.name} size={28} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6 }}>
          <Text style={{ flexShrink: 1, fontFamily: isViewer ? FONT.sansBold : FONT.sansMedium, fontSize: 15, color: colors.textPrimary }}>
            {team.name}
          </Text>
          {isViewer ? <YouTag /> : null}
        </View>
        {lines.map((line) => (
          <Text key={line} style={{ fontFamily: FONT.sansMedium, fontSize: 12, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
            {line}
          </Text>
        ))}
      </View>
      {points === undefined ? null : (
        <View style={{ alignItems: "center" }}>
          <Text maxFontSizeMultiplier={2} style={[number, { fontSize: 26 }]}>
            {points}
          </Text>
          <Text maxFontSizeMultiplier={2} style={{ fontFamily: FONT.sansMedium, fontSize: 11, color: colors.textSecondary }}>
            pts
          </Text>
        </View>
      )}
    </PressBounce>
  );
}
