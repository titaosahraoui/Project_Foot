import { KindChip, PressBounce } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { colors } from "@footconnect/ui";
import { ChevronRight } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import type { StatusWords } from "../../lib/tournaments";
import { FONT } from "../../theme/font-names";

/** A row of Play's Tournaments: its name, at most two lines and its status. One item. */
export function TournamentListRow({
  name,
  dates,
  terms,
  status,
  hint,
  first,
  onPress,
}: {
  name: string;
  dates?: string;
  terms: readonly string[];
  status: StatusWords;
  hint: string;
  first?: boolean;
  onPress: () => void;
}) {
  return (
    <PressBounce
      role="button"
      accessibilityLabel={[name, status.word, dates, ...terms].filter(Boolean).join(", ")}
      accessibilityHint={hint}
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
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>{name}</Text>
        {dates ? (
          <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{dates}</Text>
        ) : null}
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
          {terms.join(" · ")}
        </Text>
        <KindChip kind={status.kind} word={status.word} />
      </View>
      <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={16} />
    </PressBounce>
  );
}
