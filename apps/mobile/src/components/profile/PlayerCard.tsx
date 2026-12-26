import { Icon } from "@/components/ui/icon";
import { Eyebrow, raisedSurface, StandingBlock, useCountUp } from "@/components/stadium";
import type { AuthUser, PlayerPosition } from "@footconnect/shared";
import { colors, stadium } from "@footconnect/ui";
import { LocateFixed, LocateOff, MapPin } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import type { DivisionStanding } from "../../lib/division-standing";
import type { WhereYouPlayWords } from "../../lib/where-you-play";
import { positionBand, skillPips, type ProfileElo, type profileNumbers } from "../../lib/profile-card";
import { FONT } from "../../theme/font-names";
import { PlayerAvatar } from "../team";

/** The band's colour by the line the position plays in, as on the Lineup's player cards. Never lime. */
const BAND: Record<PlayerPosition | "none", string> = {
  GK: stadium.lineKeeper,
  DEF: stadium.lineDefence,
  MID: stadium.lineMidfield,
  FWD: stadium.lineAttack,
  FLEX: stadium.lineBench,
  none: stadium.lineBench,
};

function CardNumber({
  label,
  value,
  spoken,
}: {
  label: string;
  value: number | null;
  spoken: string;
}) {
  const counted = useCountUp(value);
  return (
    <View accessible accessibilityLabel={spoken} style={{ flex: 1, alignItems: "center", gap: 2, paddingHorizontal: 4 }}>
      <Eyebrow>{label}</Eyebrow>
      <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 32, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
        {value === null ? "—" : (counted ?? value)}
      </Text>
    </View>
  );
}

/** The full badge's size on the card, in points. */
const BADGE = 104;

/** The Player Elo's block. It keeps its height while it loads, so the card doesn't jump. */
function PlayerElo({ elo, onOpenLadder }: { elo: ProfileElo; onOpenLadder: (standing: DivisionStanding) => void }) {
  if (elo.standing) {
    const { standing } = elo;
    return <StandingBlock standing={standing} size={BADGE} onPress={() => onOpenLadder(standing)} />;
  }
  return (
    <View accessible accessibilityLabel={elo.spoken} style={{ minHeight: BADGE, justifyContent: "center", gap: 2 }}>
      <Eyebrow>Player Elo</Eyebrow>
      <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 44, lineHeight: 46, color: colors.textPrimary }}>
        —
      </Text>
      {elo.caption ? (
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary }}>{elo.caption}</Text>
      ) : null}
    </View>
  );
}

/**
 * You as a portrait card: a band with the position code big and its word, and the avatar; the name
 * big with the email; skill as four pips and a word, the cities with a pin and whether location is on; the bio; then
 * the full Division badge beside your Player Elo, which opens the ladder; then Teams and Captain of
 * along the bottom, counting up. During Placement the badge is the empty ball.
 */
export function PlayerCard({
  profile,
  place,
  numbers,
  elo,
  onOpenLadder,
}: {
  profile: AuthUser;
  place: WhereYouPlayWords;
  numbers: ReturnType<typeof profileNumbers> | null;
  elo: ProfileElo;
  onOpenLadder: (standing: DivisionStanding) => void;
}) {
  const band = positionBand(profile.position);
  const pips = skillPips(profile.skillLevel);
  const bio = profile.bio?.trim();
  return (
    <View style={[raisedSurface, { overflow: "hidden" }]}>
      <View
        accessible
        accessibilityLabel={`${profile.displayName}, ${band.word}`}
        style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 16, backgroundColor: `${BAND[profile.position ?? "none"]}33` }}
      >
        <View style={{ flex: 1 }}>
          <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 54, lineHeight: 56, color: colors.textPrimary }}>
            {band.code}
          </Text>
          <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 13, letterSpacing: 1, textTransform: "uppercase", color: colors.textPrimary }}>
            {band.word}
          </Text>
        </View>
        <PlayerAvatar name={profile.displayName} uri={profile.avatarUrl} className="size-20" />
      </View>

      <View style={{ padding: 16, gap: 14 }}>
        <View style={{ gap: 2 }}>
          <Text style={{ fontFamily: FONT.heading, fontSize: 30, lineHeight: 32, textTransform: "uppercase", color: colors.textPrimary }}>
            {profile.displayName}
          </Text>
          <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>{profile.email}</Text>
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
          <View accessible accessibilityLabel={pips.label} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flexDirection: "row", gap: 3 }}>
              {[1, 2, 3, 4].map((n) => (
                <View
                  key={n}
                  style={{
                    width: 14,
                    height: 8,
                    borderRadius: 2,
                    backgroundColor: n <= pips.filled ? colors.textPrimary : stadium.fillTrack,
                  }}
                />
              ))}
            </View>
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textPrimary }}>{pips.word}</Text>
          </View>
          <View accessible accessibilityLabel={place.spoken} style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 8, flexShrink: 1 }}>
            {place.cities ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 1 }}>
                <Icon as={MapPin} aria-hidden color={colors.textSecondary} size={15} />
                <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: place.unanswered ? colors.textMuted : colors.textPrimary, flexShrink: 1 }}>
                  {place.cities}
                </Text>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 1 }}>
              <Icon as={place.location === "Location on" ? LocateFixed : LocateOff} aria-hidden color={colors.textSecondary} size={15} />
              <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: place.location === "Location on" ? colors.textPrimary : colors.textMuted, flexShrink: 1 }}>
                {place.location}
              </Text>
            </View>
          </View>
        </View>

        {bio ? (
          <Text accessibilityLabel={`About you, ${bio}`} style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
            {bio}
          </Text>
        ) : null}
      </View>

      <View style={{ padding: 16, borderTopWidth: 1, borderTopColor: colors.borderSubtle, overflow: "hidden" }}>
        <PlayerElo elo={elo} onOpenLadder={onOpenLadder} />
      </View>

      <View style={{ flexDirection: "row", paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.borderSubtle }}>
        <CardNumber label="Teams" value={numbers?.teams ?? null} spoken={numbers ? `Teams, ${numbers.teams}` : "Teams loading"} />
        <CardNumber
          label="Captain of"
          value={numbers?.captainOf ?? null}
          spoken={numbers ? `Captain of ${numbers.captainOf}` : "Captain of, loading"}
        />
      </View>
    </View>
  );
}
