/** PROTOTYPE (#259). The standing drawn three ways, and what those share. */
import { DIVISIONS, type DivisionLevel } from "@footconnect/shared";
import { colors, stadium } from "@footconnect/ui";
import { ChevronRight } from "lucide-react-native";
import * as React from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { Icon } from "@/components/ui/icon";
import { Eyebrow, PressBounce, useCountUp } from "@/components/stadium";
import { FONT } from "../../theme/font-names";
import { METAL } from "../prototype-badges/art";
import { BadgeArt } from "../prototype-badges/BadgeArt";
import { Ball } from "../prototype-promotion/pieces";
import { emptyWords, nameOf, rangeOf, spoken, toNext, usePlaces, type Standing } from "./places";

export const LEVELS: DivisionLevel[] = [1, 2, 3, 4, 5, 6];

export function Words({ children, size = 14, bold, color = colors.textSecondary, center }: { children: React.ReactNode; size?: number; bold?: boolean; color?: string; center?: boolean }) {
  return (
    <Text style={{ fontFamily: bold ? FONT.sansSemibold : FONT.sansMedium, fontSize: size, lineHeight: size * 1.35, color, textAlign: center ? "center" : "left", fontVariant: ["tabular-nums"] }}>
      {children}
    </Text>
  );
}

export function Title({ children, size, center }: { children: string; size: number; center?: boolean }) {
  return (
    <Text style={{ fontFamily: FONT.heading, fontSize: size, lineHeight: size * 1.1, textTransform: "uppercase", color: colors.textPrimary, textAlign: center ? "center" : "left" }}>
      {children}
    </Text>
  );
}

/** The full badge, or the empty ball during Placement and while Unranked. */
export function FullBadge({ level, size }: { level: DivisionLevel | null; size: number }) {
  return (
    <View aria-hidden style={{ width: size, height: size }}>
      {level === null ? <Ball level={1} size={size} panels={[]} core="empty" /> : <Ball level={level} size={size} />}
    </View>
  );
}

/** A still, soft light in the badge's metal, behind a hero. */
export function Halo({ level, size }: { level: DivisionLevel; size: number }) {
  const id = `h${React.useId().replace(/[^A-Za-z0-9]/g, "")}`;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: "50%", top: "50%", marginLeft: -size / 2, marginTop: -size / 2 }}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={METAL[level].light} stopOpacity="0.34" />
            <Stop offset="0.55" stopColor={METAL[level].mid} stopOpacity="0.1" />
            <Stop offset="1" stopColor={METAL[level].mid} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** The bar through this Division, in its metal, over "57 Elo to Platinum". Diamond has only the words. */
export function NextLine({ standing, center }: { standing: Standing; center?: boolean }) {
  const { french } = usePlaces();
  const { words, ratio } = toNext(standing, french);
  if (standing.level === null) return null;
  return (
    <View style={{ gap: 5, alignSelf: "stretch" }}>
      {ratio === null ? null : (
        <View style={{ height: 6, borderRadius: 3, overflow: "hidden", backgroundColor: stadium.fillTrack }}>
          <View style={{ width: `${Math.max(ratio * 100, 2)}%`, height: 6, borderRadius: 3, backgroundColor: METAL[standing.level].light }} />
        </View>
      )}
      <Words center={center}>{words}</Words>
    </View>
  );
}

/** Placement as four pips. Never panels: a panel means a Division. */
export function PlacementPips({ done, center }: { done: number; center?: boolean }) {
  return (
    <View style={{ flexDirection: "row", gap: 4, alignSelf: center ? "center" : "flex-start" }}>
      {[1, 2, 3, 4].map((n) => (
        <View key={n} style={{ width: 22, height: 6, borderRadius: 3, backgroundColor: n <= done ? colors.textPrimary : stadium.fillTrack }} />
      ))}
    </View>
  );
}

export function EmptyLines({ standing, center, size = 26 }: { standing: Standing; center?: boolean; size?: number }) {
  const { french } = usePlaces();
  const w = emptyWords(standing, french);
  return (
    <View style={{ gap: 6 }}>
      <Title size={size} center={center}>{standing.who === "player" ? `${w.title} ${standing.placement ?? 0}/4` : w.title}</Title>
      {standing.who === "player" ? <PlacementPips done={standing.placement ?? 0} center={center} /> : null}
      <Words center={center}>{w.line}</Words>
    </View>
  );
}

function useElo(standing: Standing) {
  const counted = useCountUp(standing.elo);
  return standing.elo === null ? "—" : String(counted ?? standing.elo);
}

// ------------------------------------------------------------------ A: beside the number

/** Badge left; Division, Elo and the way to the next on the right. Tap for the ladder. */
export function BesideBlock({ standing, size, label, tappable = true }: { standing: Standing; size: number; label: string; tappable?: boolean }) {
  const { french, openLadder } = usePlaces();
  const elo = useElo(standing);
  const body = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
      <View>
        {standing.level ? <Halo level={standing.level} size={size * 1.4} /> : null}
        <FullBadge level={standing.level} size={size} />
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Eyebrow>{label}</Eyebrow>
          {tappable ? <Icon as={ChevronRight} aria-hidden color={colors.textSecondary} size={16} /> : null}
        </View>
        {standing.level ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 10 }}>
              <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 44, lineHeight: 46, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{elo}</Text>
              <Title size={24}>{nameOf(standing.level, french)}</Title>
            </View>
            <NextLine standing={standing} />
          </>
        ) : (
          <EmptyLines standing={standing} />
        )}
      </View>
    </View>
  );
  if (!tappable) return body;
  return (
    <PressBounce role="button" accessibilityLabel={spoken(standing, french)} accessibilityHint="Shows the six Divisions" onPress={() => openLadder(standing)} scaleTo={0.98}>
      {body}
    </PressBounce>
  );
}

// ------------------------------------------------------------------ B: the ladder on the card

/** All six badges on one line, yours big. A tap on a badge says its Elo under the strip. */
export function LadderStrip({ standing, width, tappable = true }: { standing: Standing; width: number; tappable?: boolean }) {
  const { french } = usePlaces();
  const [picked, setPicked] = React.useState<DivisionLevel | null>(null);
  React.useEffect(() => setPicked(null), [standing.level]);
  const mine = standing.level;
  const big = Math.min(76, width * 0.24);
  const small = Math.min(44, (width - (mine ? big : 0) - 5 * 6) / (mine ? 5 : 6));
  const caption = picked && picked !== mine ? `${nameOf(picked, french)}: ${rangeOf(picked, french)}` : null;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ height: big, justifyContent: "center" }}>
        <View style={{ position: "absolute", left: small / 2, right: small / 2, top: big / 2 - 1, height: 2, backgroundColor: colors.borderStrong }} />
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          {LEVELS.map((l) => {
            const size = l === mine ? big : small;
            const art = <BadgeArt direction="A" level={l} size={size} />;
            const ahead = mine === null || l > mine;
            return (
              <View key={l} style={{ borderRadius: size / 2, backgroundColor: colors.surfacePanel }}>
                <View style={{ opacity: ahead ? 0.55 : 1 }}>
                  {tappable ? (
                    <Pressable role="button" accessibilityLabel={`${nameOf(l, french)}, ${rangeOf(l, french)}${l === mine ? ", yours" : ""}`} hitSlop={{ top: 10, bottom: 10, left: 3, right: 3 }} onPress={() => setPicked(l)}>
                      {art}
                    </Pressable>
                  ) : art}
                </View>
              </View>
            );
          })}
        </View>
      </View>
      {caption ? <Words center bold color={colors.textPrimary}>{caption}</Words> : mine ? <Words center>{toNext(standing, french).words}</Words> : null}
    </View>
  );
}

export function StripBlock({ standing, width, label }: { standing: Standing; width: number; label: string }) {
  const { french } = usePlaces();
  const elo = useElo(standing);
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
        <View style={{ flexShrink: 1, gap: 2 }}>
          <Eyebrow>{label}</Eyebrow>
          {standing.level ? <Title size={34}>{nameOf(standing.level, french)}</Title> : <EmptyLines standing={standing} />}
        </View>
        {standing.level ? <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 34, lineHeight: 37, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{elo}</Text> : null}
      </View>
      <LadderStrip standing={standing} width={width} />
    </View>
  );
}

// ------------------------------------------------------------------ C: one big moment

export function HeroBlock({ standing, size }: { standing: Standing; size: number }) {
  const { french, openLadder } = usePlaces();
  const elo = useElo(standing);
  return (
    <PressBounce
      role="button"
      accessibilityLabel={spoken(standing, french)}
      accessibilityHint="Shows the six Divisions"
      onPress={() => openLadder(standing)}
      scaleTo={0.97}
      style={{ alignItems: "center", gap: 10, paddingTop: 8 }}
    >
      <View>
        {standing.level ? <Halo level={standing.level} size={size * 2} /> : null}
        <FullBadge level={standing.level} size={size} />
      </View>
      {standing.level ? (
        <>
          <View style={{ alignItems: "center" }}>
            <Title size={40} center>{nameOf(standing.level, french)}</Title>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
              <Words bold>Player Elo</Words>
              <Text style={{ fontFamily: FONT.heading, fontSize: 26, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{elo}</Text>
            </View>
          </View>
          <View style={{ width: 220 }}><NextLine standing={standing} center /></View>
        </>
      ) : (
        <EmptyLines standing={standing} center size={34} />
      )}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 2, minHeight: 28 }}>
        <Words bold>{french ? "Toutes les Divisions" : "All Divisions"}</Words>
        <Icon as={ChevronRight} aria-hidden color={colors.textSecondary} size={14} />
      </View>
    </PressBounce>
  );
}

/** Elo left to a Division above, for the ladder. */
export const gapTo = (level: DivisionLevel, s: Standing) => (s.elo === null || s.level === null || level <= s.level ? null : DIVISIONS[level - 1]!.from! - s.elo);
