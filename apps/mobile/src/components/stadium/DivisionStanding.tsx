import { Icon } from "@/components/ui/icon";
import { divisionName, PLACEMENT_MATCHES, type DivisionLevel } from "@footconnect/shared";
import { colors, divisionPalette, stadium } from "@footconnect/ui";
import { ChevronRight } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { divisionProgress, emptyStandingWords, standingLabel, type DivisionStanding } from "../../lib/division-standing";
import { FONT } from "../../theme/font-names";
import { DivisionBall } from "./DivisionBall";
import { Eyebrow } from "./Eyebrow";
import { PressBounce, useCountUp } from "./motion";

/** A still, soft light in the badge's metal, behind it. */
function Halo({ level, size }: { level: DivisionLevel; size: number }) {
  const id = `division-halo-${React.useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const metal = divisionPalette[level];
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", left: "50%", top: "50%", marginLeft: -size / 2, marginTop: -size / 2 }}
    >
      <Svg aria-hidden width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={metal.light} stopOpacity="0.34" />
            <Stop offset="0.55" stopColor={metal.mid} stopOpacity="0.1" />
            <Stop offset="1" stopColor={metal.mid} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** The full badge in its light, or the empty ball. Hidden from screen readers, like `DivisionBall`. */
export function FullBadge({ level, size }: { level: DivisionLevel | null; size: number }) {
  return (
    <View aria-hidden style={{ width: size, height: size }}>
      {level === null ? null : <Halo level={level} size={size * 1.5} />}
      <DivisionBall level={level} size={size} />
    </View>
  );
}

/** A Division's word in the heading type. It shrinks to its line rather than break. */
export function DivisionWord({ level, size }: { level: DivisionLevel; size: number }) {
  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      style={{ fontFamily: FONT.heading, fontSize: size, lineHeight: size * 1.15, textTransform: "uppercase", color: colors.textPrimary }}
    >
      {divisionName(level)}
    </Text>
  );
}

/** The bar through this Division in its metal, over "57 Elo to Platinum". Diamond has only its words. */
export function DivisionProgress({ level, elo }: { level: DivisionLevel; elo: number }) {
  const { words, ratio } = divisionProgress(level, elo);
  return (
    <View style={{ gap: 5, alignSelf: "stretch" }}>
      {ratio === null ? null : (
        <View style={{ height: 6, borderRadius: 3, overflow: "hidden", backgroundColor: stadium.fillTrack }}>
          <View style={{ width: `${ratio * 100}%`, height: 6, borderRadius: 3, backgroundColor: divisionPalette[level].light }} />
        </View>
      )}
      <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>{words}</Text>
    </View>
  );
}

/** The words beside the empty ball: Placement with its four pips, or Unranked. Pips are never panels. */
export function EmptyStanding({ standing }: { standing: DivisionStanding }) {
  const words = emptyStandingWords(standing);
  if (!words) return null;
  const { title, line, pips } = words;
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontFamily: FONT.heading, fontSize: 28, lineHeight: 31, textTransform: "uppercase", color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
        {title}
      </Text>
      {pips === null ? null : (
        <View style={{ flexDirection: "row", gap: 4 }}>
          {Array.from({ length: PLACEMENT_MATCHES }, (_, i) => (
            <View key={i} style={{ width: 22, height: 6, borderRadius: 3, backgroundColor: i < pips ? colors.textPrimary : stadium.fillTrack }} />
          ))}
        </View>
      )}
      <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary }}>{line}</Text>
    </View>
  );
}

/**
 * The full badge beside its number: the Elo counting up, the Division's word and the way to the
 * next, or the empty ball with its words. One button for a screen reader, which opens the ladder.
 */
export function StandingBlock({ standing, size, onPress }: { standing: DivisionStanding; size: number; onPress: () => void }) {
  const counted = useCountUp(standing.elo);
  return (
    <PressBounce
      role="button"
      accessibilityLabel={standingLabel(standing)}
      accessibilityHint="Shows the six Divisions"
      onPress={onPress}
      scaleTo={0.98}
      style={{ flexDirection: "row", alignItems: "center", gap: 16 }}
    >
      <FullBadge level={standing.level} size={size} />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Eyebrow>{standing.who === "team" ? "Team Elo" : "Player Elo"}</Eyebrow>
          <Icon as={ChevronRight} aria-hidden color={colors.textSecondary} size={16} />
        </View>
        {standing.level === null ? (
          <EmptyStanding standing={standing} />
        ) : (
          <>
            <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 10 }}>
              <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 44, lineHeight: 46, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
                {counted ?? standing.elo}
              </Text>
              <DivisionWord level={standing.level} size={24} />
            </View>
            <DivisionProgress level={standing.level} elo={standing.elo} />
          </>
        )}
      </View>
    </PressBounce>
  );
}
