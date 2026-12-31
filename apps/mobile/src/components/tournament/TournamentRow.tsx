import { KindChip, PressBounce } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { CITIES, type TournamentSummary } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { ChevronRight } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { datesWords, entryFeeWords, summaryStatus } from "../../lib/tournaments";
import { FONT } from "../../theme/font-names";

/** One tournament in Play's list: its name, dates, City, Format, Entry Fee, places and status. One item. */
export function TournamentRow({
  tournament: t,
  now,
  first,
  onPress,
}: {
  tournament: TournamentSummary;
  now: Date;
  first?: boolean;
  onPress: () => void;
}) {
  const status = summaryStatus(t, now);
  const dates = datesWords(t);
  const terms = [
    CITIES[t.city].name,
    FORMAT_LABEL[t.format],
    t.entryFeeAmountMinor > 0 ? `Entry Fee ${entryFeeWords(t.entryFeeAmountMinor)}` : "Free entry",
    `${t.accepted} of ${t.places} Teams`,
  ];
  return (
    <PressBounce
      role="button"
      accessibilityLabel={[t.name, status.word, dates, ...terms].join(", ")}
      accessibilityHint="Opens the tournament"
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
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>{t.name}</Text>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{dates}</Text>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
          {terms.join(" · ")}
        </Text>
        <KindChip kind={status.kind} word={status.word} />
      </View>
      <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={16} />
    </PressBounce>
  );
}
