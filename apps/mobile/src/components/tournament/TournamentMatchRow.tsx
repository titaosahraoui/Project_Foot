import { Crest, PressBounce } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { colors } from "@footconnect/ui";
import { ChevronRight } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import type { MatchView } from "../../lib/tournaments";
import { FONT } from "../../theme/font-names";
import { youBand } from "../leaderboard";

/**
 * One match of a tournament: when and at what stage, then a line for each Team with its goals, so
 * names wrap at the largest text size. `onPress` is for the viewer's own match: only the two Teams
 * can open a match page. One item.
 */
export function TournamentMatchRow({
  view: { when, night, stage, sides, status, mine, label },
  date,
  pitch,
  first,
  onPress,
}: {
  view: MatchView;
  /** Its evening, where the list isn't by evening. */
  date?: string;
  /** Where it is, when the tournament has several Pitches. */
  pitch?: string;
  first?: boolean;
  onPress?: () => void;
}) {
  const top = [night ?? date, when, stage, pitch].filter(Boolean).join(" · ");
  return (
    <PressBounce
      role={onPress ? "button" : undefined}
      accessible
      accessibilityLabel={[label, pitch].filter(Boolean).join(", ")}
      accessibilityHint={onPress ? "Opens the match" : undefined}
      disabled={!onPress}
      onPress={onPress}
      scaleTo={0.98}
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderTopWidth: first ? 0 : 1,
          borderTopColor: colors.borderSubtle,
        },
        mine !== null && youBand(mine),
      ]}
    >
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 13, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>{top}</Text>
        {sides.map(({ team, name, goals }, i) => (
          <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {team ? <Crest teamId={team.id} name={team.name} size={22} /> : null}
            <Text
              style={{
                flex: 1,
                fontFamily: team ? FONT.sansSemibold : FONT.sansMedium,
                fontSize: 15,
                color: team ? colors.textPrimary : colors.textSecondary,
              }}
            >
              {name}
            </Text>
            {goals === null ? null : (
              <Text
                maxFontSizeMultiplier={2}
                style={{ fontFamily: FONT.heading, fontSize: 22, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
              >
                {goals}
              </Text>
            )}
          </View>
        ))}
        {status ? <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary }}>{status}</Text> : null}
      </View>
      {onPress ? <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={16} /> : null}
    </PressBounce>
  );
}
