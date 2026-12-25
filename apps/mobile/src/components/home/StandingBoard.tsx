import { Icon } from "@/components/ui/icon";
import { DivisionBadge, Eyebrow, PressBounce, raisedSurface, useCountUp } from "@/components/stadium";
import type { DivisionLevel } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { ChevronRight } from "lucide-react-native";
import { Text, View } from "react-native";
import { EmptyLines, FullBadge, Halo, LadderStrip, NextLine } from "../prototype-places/parts"; // PROTOTYPE
import { nameOf, toNext, usePlaces, type Standing } from "../prototype-places/places"; // PROTOTYPE
import { divisionLabel } from "../../lib/division-mark";
import type { RatingDisplay } from "../../lib/rating-display";
import type { FormLetter, RankWords, RecentForm } from "../../lib/standing";
import { recordWords } from "../../lib/team-words";
import { FONT } from "../../theme/font-names";

const MINUS = "\u2212";

const LETTER_COLORS: Record<FormLetter, { fg: string; bg: string }> = {
  W: { fg: colors.win, bg: colors.winBg },
  D: { fg: colors.draw, bg: colors.drawBg },
  L: { fg: colors.loss, bg: colors.lossBg },
};

function DivisionWord({ children }: { children: string }) {
  return <Text style={{ fontFamily: FONT.heading, fontSize: 22, textTransform: "uppercase", color: colors.textPrimary }}>{children}</Text>;
}

function Big({ value, size }: { value: string; size: number }) {
  return (
    <Text
      allowFontScaling={false}
      numberOfLines={1}
      adjustsFontSizeToFit
      style={{ fontFamily: FONT.heading, fontSize: size, lineHeight: size * 1.05, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
    >
      {value}
    </Text>
  );
}

/** "▲ +14 last match", with its sign, so colour is never the only cue. */
function changeWords(change: number): { text: string; label: string; color: string } {
  if (change > 0) return { text: `▲ +${change} last match`, label: `up ${change} after the last match`, color: colors.win };
  if (change < 0) {
    return { text: `▼ ${MINUS}${Math.abs(change)} last match`, label: `down ${Math.abs(change)} after the last match`, color: colors.loss };
  }
  return { text: "± 0 last match", label: "no change after the last match", color: colors.textSecondary };
}

/**
 * The Team's standing as a scoreboard: Elo, big and counting up, with its Division and last change;
 * Rank; then form as W/D/L letters, the record and reliability. It reads as one item and opens the
 * Leaderboard.
 */
function StandingBoard({
  rating,
  division,
  change,
  rank,
  form,
  record,
  reliability,
  onPress,
}: {
  rating: RatingDisplay;
  /** Null while the Team is Unranked, or when the API is older than Divisions. */
  division: DivisionLevel | null;
  change: number | null;
  rank: RankWords;
  form: RecentForm;
  record: { wins: number; draws: number; losses: number };
  /** The reliability percentage, or null for a new Team. */
  reliability: number | null;
  onPress: () => void;
}) {
  const elo = useCountUp(rating.value);
  const moved = change === null ? null : changeWords(change);
  const recordText = recordWords(record);
  // PROTOTYPE (#259)
  const { place, french } = usePlaces();
  const standing: Standing = { who: "team", elo: rating.isRated ? rating.value : null, level: rating.isRated ? division : null };
  const known = division !== null || !rating.isRated;
  const label = [
    rating.isRated ? `Team Elo ${rating.value}` : "Team Elo, Unranked",
    division ? divisionLabel(division) : undefined,
    place !== "0" ? toNext(standing, french).words : undefined, // PROTOTYPE
    moved?.label,
    rank.label,
    form.label,
    `Record: ${recordText.label}`,
    reliability === null ? "New Team, no completed match yet" : `${reliability}% reliable`,
  ]
    .filter(Boolean)
    .join(". ");

  return (
    <PressBounce
      role="button"
      accessibilityLabel={label}
      accessibilityHint="Opens the Leaderboard"
      onPress={onPress}
      scaleTo={0.98}
      style={[raisedSurface, { padding: 18, gap: 14 }]}
    >
      {place === "A" && known ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View>
              {standing.level ? <Halo level={standing.level} size={150} /> : null}
              <FullBadge level={standing.level} size={92} />
            </View>
            {standing.level ? (
              <View style={{ flex: 1, gap: 3 }}>
                <Eyebrow>Team Elo</Eyebrow>
                <Big value={String(elo ?? rating.value)} size={56} />
                <DivisionWord>{nameOf(standing.level, french)}</DivisionWord>
              </View>
            ) : (
              <View style={{ flex: 1 }}><EmptyLines standing={standing} size={30} /></View>
            )}
            {standing.level ? (
              <View style={{ alignItems: "flex-end", gap: 3 }}>
                <Eyebrow>Rank</Eyebrow>
                <Big value={rank.value} size={32} />
                <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, color: colors.textSecondary }}>{rank.caption}</Text>
              </View>
            ) : null}
          </View>
          {standing.level ? <NextLine standing={standing} /> : null}
          {moved ? <Text style={{ fontFamily: FONT.sansBold, fontSize: 13, color: moved.color, fontVariant: ["tabular-nums"], marginTop: -8 }}>{moved.text}</Text> : null}
        </>
      ) : (
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
        <View style={{ flexShrink: 1, gap: 5 }}>
          <Eyebrow>Team Elo</Eyebrow>
          <Big value={rating.isRated ? String(elo ?? rating.value) : "—"} size={68} />
          {!division ? null : place === "B" ? <DivisionWord>{nameOf(division, french)}</DivisionWord> : <DivisionBadge level={division} size="md" />}
          {moved ? (
            <Text style={{ fontFamily: FONT.sansBold, fontSize: 13, color: moved.color, fontVariant: ["tabular-nums"] }}>{moved.text}</Text>
          ) : (
            <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary }}>No verified match yet</Text>
          )}
        </View>
        <View style={{ alignItems: "flex-end", gap: 2, flexShrink: 1 }}>
          <Eyebrow>Rank</Eyebrow>
          <Big value={rank.value} size={40} />
          <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, color: colors.textSecondary, textAlign: "right" }}>{rank.caption}</Text>
        </View>
      </View>
      )}
      {place === "B" && known ? <LadderStrip standing={standing} width={320} tappable={false} /> : null}
      <View style={{ height: 1, backgroundColor: colors.borderSubtle }} />
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <View style={{ gap: 6 }}>
          <Eyebrow>Form</Eyebrow>
          {form.letters.length > 0 ? (
            <View style={{ flexDirection: "row", gap: 4 }}>
              {form.letters.map((letter, i) => (
                <View
                  key={i}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 6,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: LETTER_COLORS[letter].bg,
                  }}
                >
                  <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 15, color: LETTER_COLORS[letter].fg }}>
                    {letter}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary }}>—</Text>
          )}
        </View>
        <View style={{ gap: 6, alignItems: "center" }}>
          <Eyebrow>W-D-L</Eyebrow>
          <Text style={{ fontFamily: FONT.heading, fontSize: 22, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
            {`${record.wins}-${record.draws}-${record.losses}`}
          </Text>
        </View>
        <View style={{ gap: 6, alignItems: "flex-end" }}>
          <Eyebrow>Reliable</Eyebrow>
          <Text style={{ fontFamily: FONT.heading, fontSize: 22, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
            {reliability === null ? "New" : `${reliability}%`}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-end" }}>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 13, color: colors.textSecondary }}>Leaderboard</Text>
        <Icon as={ChevronRight} aria-hidden color={colors.textSecondary} size={14} />
      </View>
    </PressBounce>
  );
}

export { StandingBoard };
