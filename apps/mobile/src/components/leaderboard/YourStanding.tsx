import { Crest, DivisionBadge, Eyebrow, raisedSurface, useCountUp } from "@/components/stadium";
import type { DivisionLevel } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { divisionLabel } from "../../lib/division-mark";
import { rankWords } from "../../lib/standing";
import { FONT } from "../../theme/font-names";

/**
 * Your standing over the podium: your crest and Team, Rank "3 of 7" and Elo counting up with its
 * Division, then the gaps ("26 Elo to No. 2, Kouba Stars"), "Top of Algiers", or why an Unranked
 * Team has no rank.
 */
export function YourStanding({
  team,
  rank,
  rankedTeamsCount,
  elo,
  division,
  lines,
}: {
  team: { id: string; name: string };
  rank: number | null | undefined;
  rankedTeamsCount?: number;
  elo: number;
  /** Null while the Team is Unranked. */
  division: DivisionLevel | null;
  lines: readonly string[];
}) {
  const words = rankWords({ rank, rankedTeamsCount });
  const counted = useCountUp(elo) ?? elo;
  return (
    <View
      accessible
      accessibilityLabel={[
        `Your Team, ${team.name}`,
        words.label,
        division ? `${elo} Elo, ${divisionLabel(division)}` : `${elo} Elo`,
        ...lines,
      ].join(". ")}
      style={[raisedSurface, { padding: 16, gap: 12 }]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Crest teamId={team.id} name={team.name} size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <Eyebrow>Your standing</Eyebrow>
          <Text numberOfLines={2} style={{ fontFamily: FONT.heading, fontSize: 22, textTransform: "uppercase", color: colors.textPrimary }}>
            {team.name}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: "row" }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Eyebrow>Rank</Eyebrow>
          <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 38, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
            {words.value}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 2, borderLeftWidth: 1, borderLeftColor: colors.borderSubtle, paddingLeft: 14 }}>
          <Eyebrow>Elo</Eyebrow>
          <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 38, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
            {counted}
          </Text>
          {division ? <DivisionBadge level={division} size="md" /> : null}
        </View>
      </View>
      {lines.length > 0 ? (
        <View style={{ gap: 4 }}>
          {lines.map((line) => (
            <Text key={line} style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
              {line}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}
