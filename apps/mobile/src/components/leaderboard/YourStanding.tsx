import { Crest, Eyebrow, raisedSurface, StandingBlock } from "@/components/stadium";
import type { City } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { Text, View } from "react-native";
import type { DivisionStanding } from "../../lib/division-standing";
import { rankWords } from "../../lib/standing";
import { FONT } from "../../theme/font-names";

/**
 * Your standing over the podium: your crest and Team; the full Division badge beside the Team Elo,
 * which opens the Team's ladder; then Rank "3 of 7" with the gaps ("26 Elo to No. 2, Kouba Stars")
 * or "Top of Oran". An Unranked Team has the empty ball and its words, and no Rank.
 */
export function YourStanding({
  team,
  rank,
  rankedTeamsCount,
  city,
  standing,
  lines,
  onOpenLadder,
}: {
  team: { id: string; name: string };
  rank: number | null | undefined;
  rankedTeamsCount?: number;
  /** The Team's home city, which the Rank counts. */
  city: City;
  standing: DivisionStanding;
  lines: readonly string[];
  onOpenLadder: () => void;
}) {
  // A ranked Team whose Rank hasn't loaded has no Rank to show, and is never called Unranked.
  const words = rank === null || rank === undefined ? null : rankWords({ rank, rankedTeamsCount, city });
  return (
    <View style={[raisedSurface, { padding: 16, gap: 14 }]}>
      <View accessible accessibilityLabel={`Your standing, ${team.name}`} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Crest teamId={team.id} name={team.name} size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <Eyebrow>Your standing</Eyebrow>
          <Text numberOfLines={2} style={{ fontFamily: FONT.heading, fontSize: 22, textTransform: "uppercase", color: colors.textPrimary }}>
            {team.name}
          </Text>
        </View>
      </View>
      <StandingBlock standing={standing} size={84} onPress={onOpenLadder} />
      {standing.level === null || (!words && lines.length === 0) ? null : (
        <View
          accessible
          accessibilityLabel={[words?.label, ...lines].filter(Boolean).join(". ")}
          style={{ gap: 4, borderTopWidth: 1, borderTopColor: colors.borderSubtle, paddingTop: 10 }}
        >
          {words ? (
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
              <Eyebrow>Rank</Eyebrow>
              <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 28, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
                {words.value}
              </Text>
            </View>
          ) : null}
          {lines.map((line) => (
            <Text key={line} style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
              {line}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}
