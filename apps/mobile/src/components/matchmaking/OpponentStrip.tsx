import { Crest, PressBounce, raisedSurface } from "@/components/stadium";
import type { OpponentRecommendation } from "@footconnect/shared";
import { colors, stadium } from "@footconnect/ui";
import * as React from "react";
import { ScrollView, Text, View } from "react-native";
import { distanceWords } from "../../lib/place-words";
import { levelLabel } from "../../lib/strength-words";
import { FONT } from "../../theme/font-names";
import { LevelNumber } from "./LevelNumber";

/** The fit score, 0 to 100, as a number with a bar. The bar is hidden from screen readers. */
function FitScore({ score }: { score: number }) {
  const share = Math.max(0, Math.min(100, score)) / 100;
  return (
    <View style={{ gap: 4, alignSelf: "stretch" }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: colors.textMuted }}>
          Fit
        </Text>
        <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 18, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
          {Math.round(score)}
        </Text>
      </View>
      <View aria-hidden style={{ height: 4, borderRadius: 2, backgroundColor: stadium.fillTrack, overflow: "hidden" }}>
        <View style={{ height: 4, width: `${share * 100}%`, borderRadius: 2, backgroundColor: colors.textSecondary }} />
      </View>
    </View>
  );
}

/**
 * One opponent as a crest tile: mark, name, Strength with the gap to yours, distance and the fit
 * score. One item; a tap opens its Team card.
 */
function OpponentTile({
  opponent,
  yourLevel,
  onPress,
}: {
  opponent: OpponentRecommendation;
  yourLevel: number | null;
  onPress: () => void;
}) {
  const distance = distanceWords(opponent.distanceKm);
  return (
    <PressBounce
      role="button"
      accessibilityLabel={`${opponent.team.name}, ${levelLabel(opponent.team, yourLevel)}, ${distance}, fit ${Math.round(opponent.score)} of 100`}
      accessibilityHint="Opens its Team card"
      onPress={onPress}
      scaleTo={0.97}
      style={[raisedSurface, { width: 150, padding: 14, gap: 8, alignItems: "center" }]}
    >
      <Crest teamId={opponent.team.id} name={opponent.team.name} size={46} />
      <Text numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textPrimary, textAlign: "center" }}>
        {opponent.team.name}
      </Text>
      <LevelNumber team={opponent.team} yourLevel={yourLevel} size={26} align="center" />
      <Text numberOfLines={1} style={{ fontFamily: FONT.sansMedium, fontSize: 12, color: colors.textSecondary }}>
        {distance}
      </Text>
      <FitScore score={opponent.score} />
    </PressBounce>
  );
}

/** Opponents for your window as a strip of crest tiles that scrolls sideways. */
function OpponentStrip({
  opponents,
  yourLevel,
  onOpen,
}: {
  opponents: readonly OpponentRecommendation[];
  yourLevel: number | null;
  onOpen: (opponent: OpponentRecommendation) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // The tiles' shadows need room, and the strip runs to the screen's edges.
      style={{ marginHorizontal: -16 }}
      contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingVertical: 6 }}
    >
      {opponents.map((o) => (
        <OpponentTile key={o.availabilityId} opponent={o} yourLevel={yourLevel} onPress={() => onOpen(o)} />
      ))}
    </ScrollView>
  );
}

export { OpponentStrip };
