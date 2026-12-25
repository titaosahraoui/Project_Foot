/**
 * PROTOTYPE (map #250, ticket #259). The app's real Profile, Home, Leaderboard and Lineup parts with
 * made-up data, over the app, so it needs no sign-in and no API. Everything pink is the prototype's.
 * On web: ?v=A|B|C|0 &p=profile|home|board|lineup &s=0..7 &fr=1 &ladder=1
 */
import { DIVISIONS, type AuthUser, type DivisionLevel } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { PenLine } from "lucide-react-native";
import * as React from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Backdrop, Button, Eyebrow, Panel, TopBar, TOP_BAR_HEIGHT } from "@/components/stadium";
import { getRatingDisplay } from "../../lib/rating-display";
import { profileElo } from "../../lib/profile-card";
import { rankWords, recentForm } from "../../lib/standing";
import { FONT } from "../../theme/font-names";
import { ActionDeck, StandingBoard } from "../home";
import { LeaderboardRow, Podium, YourStanding } from "../leaderboard";
import { PlayerCard, TeamCrestRow } from "../profile";
import { FullBadge } from "./parts";
import { LadderHost } from "./Ladder";
import { PLACES, query, usePlaces } from "./places";
import { PlayerCardTile } from "../team/PlayerCardTile";

const PINK = "#ff2bd6";
const PAGES = [["profile", "Profile"], ["home", "Home"], ["board", "Leaderboard"], ["lineup", "Lineup"]] as const;
type Page = (typeof PAGES)[number][0];

/** What the badge has to cope with. The last is a Gold kept below its limit, inside the 25-point cushion. */
const STATES: { name: string; level: DivisionLevel | null; elo: number; change: number }[] = [
  { name: "None", level: null, elo: 1000, change: 0 },
  { name: "Iron", level: 1, elo: 764, change: -9 },
  { name: "Bronze", level: 2, elo: 851, change: 11 },
  { name: "Silver", level: 3, elo: 962, change: 14 },
  { name: "Gold", level: 4, elo: 1043, change: 12 },
  { name: "Platinum", level: 5, elo: 1158, change: 8 },
  { name: "Diamond", level: 6, elo: 1236, change: 10 },
  { name: "Gold, kept", level: 4, elo: 981, change: -16 },
];

const ME = { id: "me", email: "player@example.com", displayName: "Yacine Brahimi", avatarUrl: null, position: "MID", skillLevel: "INTERMEDIATE", bio: null } as unknown as AuthUser;
const TEAM = { id: "team-4", name: "Atlas Hydra FC" };
const PEOPLE = ["Samir Haddad", "Nadir Belaid", "Rayan Mansouri", "Yacine Brahimi", "Amine Ziani", "Karim Saadi"];
const CODES = [["GK", "keeper"], ["CB", "defence"], ["LB", "defence"], ["CM", "midfield"], ["RW", "attack"], ["ST", "attack"]] as const;
const ELO: Record<DivisionLevel, number> = { 1: 764, 2: 851, 3: 962, 4: 1043, 5: 1158, 6: 1236 };
const nothing = () => undefined;

function ProfilePage({ state }: { state: (typeof STATES)[number] }) {
  const rating = state.level === null
    ? { userId: "me", elo: null, division: null, ratedMatches: 2 }
    : { userId: "me", elo: state.elo, division: state.level, ratedMatches: 9 };
  return (
    <>
      <PlayerCard key={state.name} profile={ME} area="Hydra, Algiers" numbers={{ teams: 2, captainOf: 1 }} elo={profileElo(rating, false)} />
      <Button variant="lime" label="Edit profile" icon={PenLine} onPress={nothing} />
      <Panel title="Your Teams">
        <TeamCrestRow team={{ ...TEAM, competitive: { rating: 1043, matchesPlayed: 9, wins: 5, draws: 1, losses: 3 } } as never} role="Captain" rated onPress={nothing} />
      </Panel>
    </>
  );
}

function HomePage({ state }: { state: (typeof STATES)[number] }) {
  const unranked = state.level === null;
  return (
    <>
      <StandingBoard
        key={state.name}
        rating={getRatingDisplay({ rating: state.elo, matchesPlayed: unranked ? 0 : 9 })}
        division={state.level}
        change={unranked ? null : state.change}
        rank={rankWords({ rank: unranked ? null : 3, rankedTeamsCount: 17 })}
        form={recentForm(unranked ? [] : [1, 0, 1, 0.5, 1].map((actualScore) => ({ actualScore })))}
        record={unranked ? { wins: 0, draws: 0, losses: 0 } : { wins: 5, draws: 1, losses: 3 }}
        reliability={unranked ? null : 96}
        onPress={nothing}
      />
      <ActionDeck cards={[{ kind: "find-opponent" } as never]} dueCount={0} onOpen={nothing} onFindOpponent={nothing} />
    </>
  );
}

function BoardPage({ state }: { state: (typeof STATES)[number] }) {
  const rows = ([6, 5, 4, 3, 2, 1] as const).map((l, i) => ({
    rank: i + 1, team: { id: `team-${l}`, name: ["Hydra Rovers", "Casbah Lions", "Bab Ezzouar FC", TEAM.name, "Kouba Stars", "El Biar United"][l - 1]! },
    rating: ELO[l], division: l, matchesPlayed: 9, wins: 5, draws: 1, losses: 3, isViewer: l === 4,
  }));
  const unranked = state.level === null;
  return (
    <>
      <YourStanding key={state.name} team={TEAM} rank={unranked ? null : 3} rankedTeamsCount={17} elo={state.elo} division={state.level} lines={unranked ? ["Ranked after its first verified match"] : ["26 Elo to No. 2, Kouba Stars"]} />
      <Podium rows={rows as never} onOpen={nothing} />
      <View style={{ gap: 4 }}>
        <Eyebrow>Algiers · Elo</Eyebrow>
        {rows.map((r) => <LeaderboardRow key={r.rank} {...r} onPress={nothing} />)}
      </View>
    </>
  );
}

function LineupPage({ width }: { width: number }) {
  const cell = Math.floor((width - 20) / 3);
  return (
    <View style={{ gap: 12 }}>
      <Eyebrow>Small in all three versions</Eyebrow>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {DIVISIONS.map((d) => {
          const placing = d.level === 1; // One Player in Placement.
          const [code, line] = CODES[d.level - 1]!;
          return (
            <PlayerCardTile
              key={d.level}
              width={cell}
              code={code}
              line={line}
              isCaptain={d.level === 4}
              label={PEOPLE[d.level - 1]!}
              player={{
                userId: `p${d.level}`, displayName: PEOPLE[d.level - 1]!, avatarUrl: null, verifiedAppearances: placing ? 2 : 9,
                playerRating: placing ? { userId: "p1", elo: null, division: null, ratedMatches: 2 } : { userId: `p${d.level}`, elo: ELO[d.level], division: d.level, ratedMatches: 9 },
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

function Prototype({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { place, setPlace, french, setFrench, openLadder } = usePlaces();
  const [page, setPage] = React.useState<Page>((query?.get("p") as Page | null) ?? "profile");
  const [index, setIndex] = React.useState(Number(query?.get("s") ?? 4));
  const [open, setOpen] = React.useState(!query?.get("bare"));
  const state = STATES[index]!;
  const inner = Math.min(width, 480) - 32;

  React.useEffect(() => {
    if (query?.get("ladder")) openLadder({ who: "player", elo: state.level ? state.elo : null, level: state.level, placement: 2 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const i = PLACES.findIndex((p) => p.key === place);
  const go = (step: number) => setPlace(PLACES[(i + step + PLACES.length) % PLACES.length]!.key);
  const title = PAGES.find(([key]) => key === page)![1];
  return (
    <View style={StyleSheet.absoluteFill}>
      <Backdrop />
      <ScrollView
        key={page}
        contentContainerStyle={{ width: inner + 32, alignSelf: "center", gap: 18, paddingHorizontal: 16, paddingTop: insets.top + TOP_BAR_HEIGHT + 16, paddingBottom: insets.bottom + (open ? 220 : 90) }}
      >
        {page === "profile" ? <ProfilePage state={state} /> : page === "home" ? <HomePage state={state} /> : page === "board" ? <BoardPage state={state} /> : <LineupPage width={inner} />}
      </ScrollView>
      <View style={{ position: "absolute", left: 0, right: 0, top: 0 }}>
        <TopBar title={title} action={<Pressable role="button" onPress={onClose} hitSlop={10}><Text style={styles.quiet}>Open the app</Text></Pressable>} />
      </View>

      <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center" }}>
        <View style={[styles.dock, { paddingBottom: insets.bottom + 6 }]}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Pressable accessibilityLabel="Previous version" onPress={() => go(-1)} style={styles.arrow}><Text style={styles.big}>‹</Text></Pressable>
            <Pressable role="button" accessibilityHint="Shows or hides the controls" onPress={() => setOpen(!open)} style={{ flex: 1, alignItems: "center" }}>
              <Text style={styles.big}>{`${place} · ${PLACES[i]!.name}  ${open ? "▾" : "▴"}`}</Text>
            </Pressable>
            <Pressable accessibilityLabel="Next version" onPress={() => go(1)} style={styles.arrow}><Text style={styles.big}>›</Text></Pressable>
          </View>
          {open ? (
            <>
              <Text style={styles.idea}>{PLACES[i]!.idea}</Text>
              <View style={{ flexDirection: "row", gap: 6 }}>
                {PAGES.map(([key, name]) => (
                  <Pressable key={key} role="button" aria-selected={key === page} onPress={() => setPage(key)} style={[styles.tab, key === page && styles.on]}><Text style={[styles.small, key === page && { color: PINK }]}>{name}</Text></Pressable>
                ))}
                <Pressable role="button" accessibilityLabel="French words" aria-selected={french} onPress={() => setFrench(!french)} style={[styles.tab, { flex: 0, flexBasis: 44, minWidth: 44 }, french && styles.on]}><Text style={[styles.small, french && { color: PINK }]}>FR</Text></Pressable>
              </View>
              <View style={{ flexDirection: "row", gap: 4 }}>
                {STATES.map((s, n) => (
                  <Pressable key={s.name} role="button" accessibilityLabel={s.level === null ? "Placement, or Unranked" : s.name} aria-selected={n === index} onPress={() => setIndex(n)} style={[styles.state, n === index && styles.on]}>
                    <FullBadge level={s.level} size={28} />
                    {n === 7 ? <Text style={{ position: "absolute", bottom: 0, fontSize: 9, fontWeight: "800", color: n === index ? PINK : "#fff" }}>981</Text> : null}
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}
        </View>
      </View>
      <LadderHost />
    </View>
  );
}

export function PlacesPrototype() {
  const [open, setOpen] = React.useState(true);
  const insets = useSafeAreaInsets();
  if (!__DEV__) return null;
  if (open) return <Prototype onClose={() => setOpen(false)} />;
  return (
    <>
      <Pressable accessibilityLabel="Open the badge prototype" onPress={() => setOpen(true)} style={[styles.arrow, { position: "absolute", right: 10, bottom: insets.bottom + 96, borderRadius: 24, backgroundColor: PINK }]}>
        <Text style={styles.big}>▲</Text>
      </Pressable>
      <LadderHost />
    </>
  );
}

const styles = StyleSheet.create({
  dock: { width: "100%", maxWidth: 480, gap: 8, paddingTop: 2, paddingHorizontal: 10, backgroundColor: PINK, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  arrow: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  big: { color: "#fff", fontWeight: "800", fontSize: 17 },
  idea: { color: "#fff", fontSize: 13, textAlign: "center", marginTop: -8 },
  small: { color: "#fff", fontWeight: "700", fontSize: 13 },
  tab: { flex: 1, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "#ffffff88" },
  state: { flex: 1, height: 46, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#00000055" },
  on: { backgroundColor: "#fff", borderColor: "#fff" },
  quiet: { fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textSecondary },
});
