import { Crest, KindChip, PressBounce } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import type { MatchSummary } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { ChevronRight } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { matchStatusWords, matchTournamentWords } from "../../lib/match-page";
import { formatClock, formatDay } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";

/**
 * One match in a list (Play, Matches): the kick-off big with its day, both crests and names, the
 * tournament it belongs to, the Pitch and the status. `detail` adds a line, such as a past match's result and Elo. One item.
 */
function MatchRow({
  match,
  now,
  first,
  detail,
  onPress,
}: {
  match: MatchSummary;
  now: Date;
  first?: boolean;
  detail?: string;
  onPress: () => void;
}) {
  const status = matchStatusWords(match.status, match.tournament);
  const tournament = match.tournament ? matchTournamentWords(match.tournament) : undefined;
  const kickOff = formatClock(match.startAt);
  const day = formatDay(match.startAt, now);
  const where = [match.pitch.name, FORMAT_LABEL[match.format]].filter(Boolean).join(" · ");
  return (
    <PressBounce
      role="button"
      accessibilityLabel={[`${match.homeTeam.name} versus ${match.awayTeam.name}`, tournament, day, kickOff, where, detail, status.label].filter(Boolean).join(", ")}
      accessibilityHint="Opens the match"
      onPress={onPress}
      scaleTo={0.98}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
        minHeight: 76,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.borderSubtle,
      }}
    >
      <View style={{ width: 64, alignItems: "flex-start" }}>
        <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 28, lineHeight: 30, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
          {kickOff}
        </Text>
        <Text numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textSecondary }}>
          {day}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 5 }}>
        {[match.homeTeam, match.awayTeam].map((t) => (
          <View key={t.id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Crest teamId={t.id} name={t.name} size={22} />
            <Text numberOfLines={1} style={{ flex: 1, fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textPrimary }}>
              {t.name}
            </Text>
          </View>
        ))}
        {tournament ? <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 13, color: colors.textPrimary }}>{tournament}</Text> : null}
        <Text numberOfLines={2} style={{ fontFamily: FONT.sansMedium, fontSize: 12, color: colors.textSecondary }}>
          {where}
        </Text>
        {detail ? (
          <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 13, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{detail}</Text>
        ) : null}
        <KindChip kind={status.kind} word={status.label} />
      </View>
      <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={16} />
    </PressBounce>
  );
}

export { MatchRow };
