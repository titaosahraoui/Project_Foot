/**
 * PROTOTYPE (map #250, ticket #252). The six badges big, then inside the app's real parts with
 * made-up data. Opens over the app, so it needs no sign-in and no API. Dev builds only.
 */
import { DIVISIONS, type AuthUser, type DivisionLevel } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Backdrop, DivisionBadge, Entrance, Eyebrow, raisedSurface } from "@/components/stadium";
import { FONT } from "../../theme/font-names";
import { LeaderboardRow } from "../leaderboard/LeaderboardRow";
import { PlayerCard } from "../profile/PlayerCard";
import { PlayerCardTile } from "../team/PlayerCardTile";
import { BadgeArt } from "./BadgeArt";
import { useBadgeVariant, VARIANTS } from "./variant";

const PINK = "#ff2bd6";
const ELO: Record<DivisionLevel, number> = { 1: 764, 2: 851, 3: 962, 4: 1043, 5: 1158, 6: 1236 };
const TEAMS = ["Hydra Rovers", "Casbah Lions", "Bab Ezzouar FC", "Atlas Hydra FC", "Kouba Stars", "El Biar United"];
const PEOPLE = ["Samir Haddad", "Nadir Belaid", "Rayan Mansouri", "Yacine Brahimi", "Amine Ziani", "Karim Saadi"];
const CODES = [["GK", "keeper"], ["CB", "defence"], ["LB", "defence"], ["CM", "midfield"], ["RW", "attack"], ["ST", "attack"]] as const;
const ME = {
  id: "me", email: "player@example.com", displayName: "Yacine Brahimi", avatarUrl: null, position: "MID", skillLevel: "INTERMEDIATE", bio: null,
} as unknown as AuthUser;

const range = (level: DivisionLevel) => {
  const from = DIVISIONS[level - 1]!.from;
  const next = DIVISIONS[level]?.from;
  if (from === null) return `below ${next}`;
  return next ? `${from} to ${next - 1}` : `${from} and up`;
};

function Title({ children }: { children: string }) {
  return <View style={{ marginTop: 28, marginBottom: 12 }}><Eyebrow>{children}</Eyebrow></View>;
}

function Badge({ level, size }: { level: DivisionLevel; size: number }) {
  const { variant } = useBadgeVariant();
  if (variant === "0") return <View style={{ height: size, justifyContent: "center" }}><DivisionBadge level={level} size={size * 0.2} /></View>;
  return <BadgeArt direction={variant} level={level} size={size} />;
}

function Gallery({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { variant } = useBadgeVariant();
  const [level, setLevel] = React.useState<DivisionLevel>(4);
  const page = Math.min(width, 480) - 32;
  const cell = (page - 20) / 3;
  const about = VARIANTS.find((v) => v.key === variant)!;
  return (
    <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}>
      <Backdrop />
      <ScrollView contentContainerStyle={{ width: page + 32, alignSelf: "center", paddingHorizontal: 16, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 120 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontFamily: FONT.heading, fontSize: 26, color: colors.textPrimary }}>{`${about.key} · ${about.name}`}</Text>
          <Pressable role="button" onPress={onClose} hitSlop={10}><Text style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textSecondary }}>Open the app</Text></Pressable>
        </View>
        <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>{about.idea}</Text>

        <Entrance key={`${variant}-${level}`} style={{ alignItems: "center", marginTop: 18, gap: 8 }}>
          <Badge level={level} size={Math.min(250, page * 0.7)} />
          <Text style={{ fontFamily: FONT.heading, fontSize: 40, lineHeight: 44, textTransform: "uppercase", color: colors.textPrimary }}>{DIVISIONS[level - 1]!.name}</Text>
          <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary }}>{`${range(level)} Elo`}</Text>
        </Entrance>

        <Title>The ladder. Tap one to see it big</Title>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {DIVISIONS.map((d) => (
            <Pressable
              key={d.level}
              role="button"
              accessibilityLabel={`${d.name}, ${range(d.level)} Elo`}
              onPress={() => setLevel(d.level)}
              style={{ width: cell, alignItems: "center", gap: 6, paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: d.level === level ? colors.textPrimary : colors.borderSubtle }}
            >
              <Badge level={d.level} size={cell * 0.72} />
              <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textPrimary }}>{d.name}</Text>
            </Pressable>
          ))}
        </View>

        <Title>On the Leaderboard</Title>
        <View style={[raisedSurface, { padding: 6 }]}>
          {([6, 5, 4, 3, 2, 1] as const).map((l, i) => (
            <LeaderboardRow key={l} rank={i + 1} team={{ id: `team-${l}`, name: TEAMS[l - 1]! }} rating={ELO[l]} division={l} matchesPlayed={9} wins={5} draws={1} losses={3} isViewer={l === 4} />
          ))}
        </View>

        <Title>On the Lineup's player cards</Title>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {DIVISIONS.map((d) => (
            <PlayerCardTile
              key={d.level}
              width={cell}
              code={CODES[d.level - 1]![0]}
              line={CODES[d.level - 1]![1]}
              label={PEOPLE[d.level - 1]!}
              player={{ userId: `p${d.level}`, displayName: PEOPLE[d.level - 1]!, avatarUrl: null, verifiedAppearances: 9, playerRating: { userId: `p${d.level}`, elo: ELO[d.level], division: d.level, ratedMatches: 9 } }}
            />
          ))}
        </View>

        <Title>On Profile, with the badge you tapped</Title>
        <PlayerCard key={level} profile={ME} area="Hydra, Algiers" numbers={{ teams: 2, captainOf: 1 } as never} elo={{ value: ELO[level], division: level, spoken: "Player Elo" } as never} />
      </ScrollView>
    </View>
  );
}

function Switcher() {
  const { variant, setVariant } = useBadgeVariant();
  const insets = useSafeAreaInsets();
  const i = VARIANTS.findIndex((v) => v.key === variant);
  const go = (step: number) => setVariant(VARIANTS[(i + step + VARIANTS.length) % VARIANTS.length]!.key);
  const arrow = { width: 48, height: 46, alignItems: "center", justifyContent: "center" } as const;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: insets.bottom + 20, alignItems: "center" }}>
      <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: PINK, borderRadius: 24, borderWidth: 2, borderColor: "#fff" }}>
        <Pressable accessibilityLabel="Previous direction" onPress={() => go(-1)} style={arrow}><Text style={{ color: "#fff", fontSize: 24, fontWeight: "800" }}>‹</Text></Pressable>
        <Text style={{ color: "#fff", fontWeight: "800", fontSize: 14, minWidth: 130, textAlign: "center" }}>{`${VARIANTS[i]!.key} · ${VARIANTS[i]!.name}`}</Text>
        <Pressable accessibilityLabel="Next direction" onPress={() => go(1)} style={arrow}><Text style={{ color: "#fff", fontSize: 24, fontWeight: "800" }}>›</Text></Pressable>
      </View>
    </View>
  );
}

export function BadgePrototype() {
  const [open, setOpen] = React.useState(true);
  const insets = useSafeAreaInsets();
  if (!__DEV__) return null;
  if (open) return <><Gallery onClose={() => setOpen(false)} /><Switcher /></>;
  return (
    <Pressable
      accessibilityLabel="Open the badge prototype"
      onPress={() => setOpen(true)}
      style={{ position: "absolute", right: 10, bottom: insets.bottom + 96, width: 44, height: 44, borderRadius: 22, backgroundColor: PINK, borderWidth: 2, borderColor: "#fff", alignItems: "center", justifyContent: "center" }}
    >
      <Text style={{ color: "#fff", fontWeight: "800" }}>▲</Text>
    </Pressable>
  );
}
