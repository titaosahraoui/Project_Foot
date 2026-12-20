import { Crest, PressBounce } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import type { OpponentRecommendation } from "@footconnect/shared";
import { colors, stadium } from "@footconnect/ui";
import { ChevronRight } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { describeFit } from "../../lib/fit-words";
import { distanceWords } from "../../lib/place-words";
import { reliabilityWords } from "../../lib/team-words";
import { FONT } from "../../theme/font-names";

/**
 * One opponent for a window: its crest, name, distance and reliability, the fit in words, and
 * its Elo and fit score. One item; a tap opens its Team card, where Send challenge is.
 */
function OpponentRow({
  opponent,
  windowMinutes,
  first,
  onPress,
}: {
  opponent: OpponentRecommendation;
  windowMinutes: number;
  first?: boolean;
  onPress: () => void;
}) {
  const elo = Math.round(opponent.team.elo);
  const score = Math.round(opponent.score);
  const meta = [distanceWords(opponent.distanceKm), reliabilityWords(opponent.reliability).headline].join(" · ");
  const fit = describeFit(opponent.explanation, windowMinutes);
  return (
    <PressBounce
      role="button"
      accessibilityLabel={[opponent.team.name, `${elo} Elo`, `fit ${score} of 100`, meta, fit].join(", ")}
      accessibilityHint="Opens its Team card"
      onPress={onPress}
      scaleTo={0.98}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.borderSubtle,
      }}
    >
      <Crest teamId={opponent.team.id} name={opponent.team.name} size={40} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>
          {opponent.team.name}
        </Text>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textMuted }}>{meta}</Text>
        <Text style={{ fontFamily: FONT.sans, fontSize: 13, lineHeight: 18, color: colors.textSecondary }}>{fit}</Text>
      </View>
      <View style={{ alignItems: "flex-end", gap: 4, width: 56 }}>
        <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 24, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
          {elo}
        </Text>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, color: colors.textMuted }}>{`Fit ${score}`}</Text>
        <View aria-hidden style={{ height: 4, width: 56, borderRadius: 2, backgroundColor: stadium.fillTrack, overflow: "hidden" }}>
          <View style={{ height: 4, width: `${Math.max(0, Math.min(100, score))}%`, backgroundColor: colors.textSecondary }} />
        </View>
      </View>
      <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={16} />
    </PressBounce>
  );
}

export { OpponentRow };
