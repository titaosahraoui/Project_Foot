import { Icon } from "@/components/ui/icon";
import { DivisionBadge, Eyebrow, raisedSurface, useCountUp } from "@/components/stadium";
import type { AuthUser, DivisionLevel, PlayerPosition } from "@footconnect/shared";
import { colors, stadium } from "@footconnect/ui";
import { MapPin } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { positionBand, skillPips, type ProfileElo, type profileNumbers } from "../../lib/profile-card";
import { FONT } from "../../theme/font-names";
import { PlayerAvatar } from "../team";
import { BesideBlock, HeroBlock, StripBlock } from "../prototype-places/parts"; // PROTOTYPE
import { usePlaces, type Standing } from "../prototype-places/places"; // PROTOTYPE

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
  division = null,
  caption,
  spoken,
}: {
  label: string;
  value: number | null;
  division?: DivisionLevel | null;
  caption?: string;
  spoken: string;
}) {
  const counted = useCountUp(value);
  return (
    <View accessible accessibilityLabel={spoken} style={{ flex: 1, alignItems: "center", gap: 2, paddingHorizontal: 4 }}>
      <Eyebrow>{label}</Eyebrow>
      <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 32, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
        {value === null ? "—" : (counted ?? value)}
      </Text>
      {division ? <DivisionBadge level={division} /> : null}
      {caption ? (
        <Text numberOfLines={2} style={{ textAlign: "center", fontFamily: FONT.sansMedium, fontSize: 12, color: colors.textSecondary }}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * You as a portrait card: a band with the position code big and its word, and the avatar; the name
 * big with the email; skill as four pips and a word, and the area with a pin; the bio; then Teams,
 * Captain of and your Player Elo with its Division along the bottom, counting up. During Placement
 * the Elo is a dash over "Placement 2 of 4".
 */
export function PlayerCard({
  profile,
  area,
  numbers,
  elo,
}: {
  profile: AuthUser;
  area: string | null;
  numbers: ReturnType<typeof profileNumbers> | null;
  elo: ProfileElo;
}) {
  const band = positionBand(profile.position);
  const pips = skillPips(profile.skillLevel);
  const bio = profile.bio?.trim();
  // PROTOTYPE (#259): the Player Elo leaves the bottom row and gets room of its own.
  const { place } = usePlaces();
  const [width, setWidth] = React.useState(326);
  const inPlacement = elo.caption.startsWith("Placement");
  const roomy = place !== "0" && (elo.division !== null || inPlacement);
  const standing: Standing = { who: "player", elo: elo.value, level: elo.division, placement: inPlacement ? Number(elo.caption.split(" ")[1]) : undefined };
  const card = (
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
          <View accessible accessibilityLabel={`Area, ${area ?? "not set"}`} style={{ flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 1 }}>
            <Icon as={MapPin} aria-hidden color={colors.textSecondary} size={15} />
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: area ? colors.textPrimary : colors.textMuted, flexShrink: 1 }}>
              {area ?? "No area yet"}
            </Text>
          </View>
        </View>

        {bio ? (
          <Text accessibilityLabel={`About you, ${bio}`} style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
            {bio}
          </Text>
        ) : null}
      </View>

      {roomy && place !== "C" ? (
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width - 32)} style={{ padding: 16, borderTopWidth: 1, borderTopColor: colors.borderSubtle, overflow: "hidden" }}>
          {place === "A" ? <BesideBlock standing={standing} size={104} label="Player Elo" /> : <StripBlock standing={standing} width={width} label="Player Elo" />}
        </View>
      ) : null}

      <View style={{ flexDirection: "row", paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.borderSubtle }}>
        <CardNumber label="Teams" value={numbers?.teams ?? null} spoken={numbers ? `Teams, ${numbers.teams}` : "Teams loading"} />
        <CardNumber
          label="Captain of"
          value={numbers?.captainOf ?? null}
          spoken={numbers ? `Captain of ${numbers.captainOf}` : "Captain of, loading"}
        />
        {roomy ? null : <CardNumber label="Player Elo" {...elo} />}
      </View>
    </View>
  );
  if (!roomy || place !== "C") return card;
  return <View style={{ gap: 18 }}><HeroBlock standing={standing} size={168} />{card}</View>;
}
