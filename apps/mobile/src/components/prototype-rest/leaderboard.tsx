/**
 * PROTOTYPE (#207): the Leaderboard in the Stadium direction. Throwaway.
 *
 * A "Podium and table": your standing as a scoreboard, the top three on a podium, then the table.
 * B "Ladder around you": your rank big, then the Teams just above and below you as rungs with the
 * Elo gap between each, then the top three and the full table behind "Full table".
 *
 * Your Team's row stands out without lime: a band in your crest's colour, a crest-coloured edge,
 * bolder type, and the word YOU. Off screen, it's pinned above the tab bar.
 */
import type { LeaderboardEntry } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Medal } from "lucide-react-native";
import * as React from "react";
import { ActivityIndicator, RefreshControl, Text, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import Animated, { FadeInDown, FadeInUp } from "react-native-reanimated";
import { Icon } from "@/components/ui/icon";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth-context";
import { queryKeys } from "../../lib/query-keys";
import { teamsCaptainedBy } from "../../lib/team-summary";
import { recordWords } from "../../lib/team-words";
import { FONT } from "../../theme/font-names";
import { Card, PageTopBar, StadiumPage, text, TOP_BAR } from "../prototype-play/kit";
import { PressBounce, useCountUp } from "../prototype-shell/motion";
import { BigNumber, Eyebrow, GhostButton } from "../prototype-shell/parts";
import { crestColors, TeamMark } from "../prototype-shell/TeamMark";

const AREA = "algiers";

function useBoard() {
  const { user } = useAuth();
  const nav = useNavigation<any>();
  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const board = useQuery({
    queryKey: queryKeys.leaderboard(AREA, { pageSize: 100 }),
    queryFn: () => api.getLeaderboard({ area: AREA, page: 1, pageSize: 100 }),
  });
  const teams = teamsQuery.data ?? [];
  const mine = teamsCaptainedBy(teams, user?.id)[0] ?? teams[0];
  const rows = board.data?.items ?? [];
  const myIndex = mine ? rows.findIndex((r) => r.team.id === mine.id) : -1;
  return {
    board,
    teamsQuery,
    rows,
    total: board.data?.total ?? rows.length,
    mine,
    me: myIndex >= 0 ? rows[myIndex]! : undefined,
    myIndex,
    unranked: Boolean(mine && mine.competitive.matchesPlayed === 0),
    open: (teamId: string) => nav.navigate("TeamDetail", { teamId }),
    refresh: () => {
      void board.refetch();
      void teamsQuery.refetch();
    },
  };
}
type Board = ReturnType<typeof useBoard>;

/** Your row's look: a band and an edge in your crest's colour. */
function ownStyle(teamId: string) {
  const [top] = crestColors(teamId);
  return { backgroundColor: `${top}55`, borderColor: top, borderLeftWidth: 4 };
}

function YouTag() {
  return (
    <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, backgroundColor: colors.textPrimary }}>
      <Text style={{ fontFamily: FONT.sansBold, fontSize: 10, letterSpacing: 0.8, color: colors.bgBase }}>YOU</Text>
    </View>
  );
}

/** One line of the table: rank, crest, name, played, record, Elo. */
function TableRow({ e, own, onPress, dense = false }: { e: LeaderboardEntry; own: boolean; onPress: () => void; dense?: boolean }) {
  const record = recordWords(e);
  return (
    <PressBounce
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={[own ? "Your Team" : undefined, `No. ${e.rank}`, e.team.name, `${e.rating} Elo`, `${e.matchesPlayed} played`, record.label].filter(Boolean).join(", ")}
      onPress={onPress}
      style={[
        { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: dense ? 9 : 12, paddingHorizontal: 12, borderRadius: 14, borderWidth: own ? 1 : 0, borderColor: "transparent" },
        own && ownStyle(e.team.id),
      ]}
    >
      <Text style={{ width: 30, fontFamily: FONT.heading, fontSize: own ? 22 : 19, color: own ? colors.textPrimary : colors.textSecondary, fontVariant: ["tabular-nums"] }}>{e.rank}</Text>
      <TeamMark id={e.team.id} name={e.team.name} size={own ? 32 : 28} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: own ? FONT.sansBold : FONT.sansSemibold, fontSize: 15, color: colors.textPrimary }}>
            {e.team.name}
          </Text>
          {own ? <YouTag /> : null}
        </View>
        <Text style={[text.muted, { fontVariant: ["tabular-nums"] }]}>
          {e.matchesPlayed} P · {record.text}
        </Text>
      </View>
      <BigNumber value={String(e.rating)} size={own ? 26 : 22} />
    </PressBounce>
  );
}

/** Your row when it's off screen, or when you're Unranked or below the rows loaded. */
function PinnedOwn({ b }: { b: Board }) {
  if (!b.mine) return null;
  if (b.me) return <TableRow e={b.me} own onPress={() => b.open(b.me!.team.id)} dense />;
  return (
    <PressBounce
      accessibilityRole="button"
      accessibilityLabel={`Your Team, ${b.mine.name}, ${b.unranked ? "Unranked, no verified match yet" : `${b.mine.competitive.rating} Elo, below the top ${b.rows.length}`}`}
      onPress={() => b.open(b.mine!.id)}
      style={[{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, borderWidth: 1 }, ownStyle(b.mine.id)]}
    >
      <Text style={{ width: 30, fontFamily: FONT.heading, fontSize: 19, color: colors.textSecondary }}>–</Text>
      <TeamMark id={b.mine.id} name={b.mine.name} size={30} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: FONT.sansBold, fontSize: 15, color: colors.textPrimary }}>{b.mine.name}</Text>
          <YouTag />
        </View>
        <Text style={text.muted}>{b.unranked ? "Unranked · No verified match yet" : `Below the top ${b.rows.length}`}</Text>
      </View>
      {b.unranked ? null : <BigNumber value={String(b.mine.competitive.rating)} size={22} />}
    </PressBounce>
  );
}

function Pin({ children }: { children: React.ReactNode }) {
  return (
    <Animated.View entering={FadeInUp.springify().damping(18)} style={{ position: "absolute", left: 12, right: 12, bottom: 10, borderRadius: 16, backgroundColor: colors.bgBase, shadowColor: "#000", shadowOpacity: 0.7, shadowRadius: 16 }}>
      {children}
    </Animated.View>
  );
}

function States({ b, children }: { b: Board; children: React.ReactNode }) {
  if (b.board.isPending) return <ActivityIndicator color={colors.brand} style={{ paddingVertical: 40 }} />;
  if (b.board.isError)
    return (
      <Card style={{ gap: 10 }}>
        <Text style={text.strong}>Couldn't load the Leaderboard.</Text>
        <GhostButton label="Try again" onPress={b.refresh} />
      </Card>
    );
  if (b.rows.length === 0)
    return (
      <Card style={{ gap: 4 }}>
        <Text style={text.strong}>No ranked Teams yet</Text>
        <Text style={text.body}>A Team is ranked after its first verified match.</Text>
      </Card>
    );
  return <>{children}</>;
}

/** Tracks whether your row is on screen, so it can be pinned when it isn't. */
function useOwnRowVisibility(offset: React.RefObject<number>) {
  const [rowY, setRowY] = React.useState<number | null>(null);
  const [visible, setVisible] = React.useState(true);
  const view = React.useRef({ y: 0, h: 800 });
  const check = (y: number | null) => {
    if (y === null) return setVisible(false);
    y += offset.current ?? 0;
    const top = view.current.y + TOP_BAR + 40;
    const bottom = view.current.y + view.current.h - 80;
    setVisible(y > top && y < bottom);
  };
  return {
    visible,
    onRowLayout: (e: LayoutChangeEvent) => {
      const y = e.nativeEvent.layout.y;
      setRowY(y);
      check(y);
    },
    scroll: {
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        view.current = { y: e.nativeEvent.contentOffset.y, h: e.nativeEvent.layoutMeasurement.height };
        check(rowY);
      },
      onLayout: (e: LayoutChangeEvent) => {
        view.current.h = e.nativeEvent.layout.height;
      },
      scrollEventThrottle: 64,
    },
  };
}

// ---------------------------------------------------------------------------
// A: Podium and table
// ---------------------------------------------------------------------------

function Podium({ rows, mineId, open }: { rows: LeaderboardEntry[]; mineId?: string; open: (id: string) => void }) {
  const order = [rows[1], rows[0], rows[2]].filter(Boolean) as LeaderboardEntry[];
  const height: Record<number, number> = { 1: 74, 2: 54, 3: 40 };
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
      {order.map((e, i) => {
        const own = e.team.id === mineId;
        return (
          <Animated.View key={e.team.id} entering={FadeInUp.delay(i * 90).springify().damping(14)} style={{ flex: 1 }}>
            <PressBounce
              accessibilityRole="button"
              accessibilityLabel={`No. ${e.rank}, ${e.team.name}, ${e.rating} Elo${own ? ", your Team" : ""}`}
              onPress={() => open(e.team.id)}
              style={{ alignItems: "center", gap: 6 }}
            >
              <TeamMark id={e.team.id} name={e.team.name} size={e.rank === 1 ? 56 : 44} />
              <Text numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 12.5, color: colors.textPrimary, textAlign: "center", minHeight: 32 }}>
                {e.team.name}
              </Text>
              {own ? <YouTag /> : null}
              <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>{e.rating} Elo</Text>
              <View
                style={[
                  { alignSelf: "stretch", height: height[e.rank] ?? 40, borderTopLeftRadius: 12, borderTopRightRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceContainerHigh, borderWidth: 1, borderColor: colors.borderStrong },
                  own && ownStyle(e.team.id),
                ]}
              >
                <BigNumber value={String(e.rank)} size={e.rank === 1 ? 40 : 32} />
              </View>
            </PressBounce>
          </Animated.View>
        );
      })}
    </View>
  );
}

function Standing({ b }: { b: Board }) {
  const elo = useCountUp(b.me ? b.me.rating : b.mine && !b.unranked ? b.mine.competitive.rating : null);
  if (!b.mine) return null;
  const above = b.myIndex > 0 ? b.rows[b.myIndex - 1] : undefined;
  const below = b.myIndex >= 0 ? b.rows[b.myIndex + 1] : undefined;
  return (
    <Card style={[{ gap: 12 }, { borderColor: crestColors(b.mine.id)[0] }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <TeamMark id={b.mine.id} name={b.mine.name} size={48} />
        <View style={{ flex: 1 }}>
          <Eyebrow>Your Team</Eyebrow>
          <Text numberOfLines={1} style={{ fontFamily: FONT.heading, fontSize: 22, color: colors.textPrimary, textTransform: "uppercase" }}>{b.mine.name}</Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 20 }}>
        <View accessible accessibilityLabel={b.me ? `Number ${b.me.rank} of ${b.total}` : b.unranked ? "Unranked" : "Not in the top rows"}>
          <Eyebrow>Rank</Eyebrow>
          <BigNumber value={b.me ? `${b.me.rank}` : "–"} unit={b.me ? `of ${b.total}` : b.unranked ? "Unranked" : undefined} size={44} />
        </View>
        <View accessible accessibilityLabel={elo === null ? "No Elo yet" : `${elo} Elo`}>
          <Eyebrow>Elo</Eyebrow>
          <BigNumber value={elo === null ? "–" : String(elo)} size={44} />
        </View>
      </View>
      {b.me ? (
        <View style={{ gap: 4 }}>
          {above ? <Gap icon={ChevronUp} text={`${above.rating - b.me.rating} Elo to No. ${above.rank}, ${above.team.name}`} /> : <Gap icon={Medal} text="Top of Algiers" />}
          {below ? <Gap icon={ChevronDown} text={`${b.me.rating - below.rating} Elo ahead of No. ${below.rank}, ${below.team.name}`} /> : null}
        </View>
      ) : b.unranked ? (
        <Text style={text.body}>Your Team is ranked after its first verified match.</Text>
      ) : null}
    </Card>
  );
}

function Gap({ icon, text: words }: { icon: React.ComponentProps<typeof Icon>["as"]; text: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Icon as={icon} aria-hidden color={colors.textSecondary} size={15} />
      <Text style={[text.body, { fontSize: 14 }]}>{words}</Text>
    </View>
  );
}

export function LeaderboardPodiumA() {
  const b = useBoard();
  const tableY = React.useRef(0);
  const v = useOwnRowVisibility(tableY);
  const pin = b.mine && !v.visible;
  return (
    <View style={{ flex: 1 }}>
      <StadiumPage
        topBar={<PageTopBar title="Leaderboard" subtitle="Algiers" />}
        scroll={{ ...v.scroll, refreshControl: <RefreshControl refreshing={b.board.isRefetching} onRefresh={b.refresh} tintColor={colors.textPrimary} /> }}
        contentStyle={{ paddingBottom: 110 }}
      >
        <Standing b={b} />
        <States b={b}>
          <Podium rows={b.rows.slice(0, 3)} mineId={b.mine?.id} open={b.open} />
          <View onLayout={(e) => (tableY.current = e.nativeEvent.layout.y)} style={{ gap: 2 }}>
            <View style={{ flexDirection: "row", paddingHorizontal: 12, paddingBottom: 6 }}>
              <Eyebrow style={{ width: 70 }}>#</Eyebrow>
              <Eyebrow style={{ flex: 1 }}>Team</Eyebrow>
              <Eyebrow>Elo</Eyebrow>
            </View>
            {b.rows.map((e, i) => {
              const own = e.team.id === b.mine?.id;
              return (
                <Animated.View
                  key={e.team.id}
                  entering={FadeInDown.delay(Math.min(i, 10) * 30).springify().damping(18)}
                  onLayout={own ? v.onRowLayout : undefined}
                >
                  <TableRow e={e} own={own} onPress={() => b.open(e.team.id)} />
                </Animated.View>
              );
            })}
          </View>
        </States>
      </StadiumPage>
      {pin ? (
        <Pin>
          <PinnedOwn b={b} />
        </Pin>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// B: Ladder around you
// ---------------------------------------------------------------------------

function Rung({ e, own, onPress }: { e: LeaderboardEntry; own: boolean; onPress: () => void }) {
  return (
    <PressBounce
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${own ? "Your Team, " : ""}No. ${e.rank}, ${e.team.name}, ${e.rating} Elo, ${recordWords(e).label}`}
      onPress={onPress}
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          padding: own ? 16 : 12,
          borderRadius: 18,
          backgroundColor: colors.surfacePanel,
          borderWidth: 1,
          borderColor: colors.borderDefault,
          marginHorizontal: own ? 0 : 14,
        },
        own && ownStyle(e.team.id),
      ]}
    >
      <BigNumber value={String(e.rank)} size={own ? 40 : 26} color={own ? colors.textPrimary : colors.textSecondary} style={{ width: own ? 52 : 38 }} />
      <TeamMark id={e.team.id} name={e.team.name} size={own ? 44 : 32} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text numberOfLines={own ? 2 : 1} style={{ flexShrink: 1, fontFamily: own ? FONT.heading : FONT.sansSemibold, fontSize: own ? 20 : 15, lineHeight: own ? 21 : undefined, color: colors.textPrimary, textTransform: own ? "uppercase" : "none" }}>
            {e.team.name}
          </Text>
          {own ? <YouTag /> : null}
        </View>
        <Text style={text.muted}>{recordWords(e).text}</Text>
      </View>
      <BigNumber value={String(e.rating)} unit="Elo" size={own ? 28 : 20} />
    </PressBounce>
  );
}

function GapPill({ points }: { points: number }) {
  return (
    <View accessible accessibilityLabel={`${points} Elo apart`} style={{ alignItems: "center", paddingVertical: 3 }}>
      <View style={{ width: 2, height: 6, backgroundColor: colors.borderStrong }} />
      <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1, borderColor: colors.borderStrong }}>
        <Text style={{ fontFamily: FONT.sansBold, fontSize: 11, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>{points} Elo</Text>
      </View>
      <View style={{ width: 2, height: 6, backgroundColor: colors.borderStrong }} />
    </View>
  );
}

export function LeaderboardLadderB() {
  const b = useBoard();
  const [full, setFull] = React.useState(false);
  const rank = useCountUp(b.me ? b.me.rank : null, { from: b.me ? Math.min(b.total, b.me.rank + 8) : undefined, durationMs: 800 });
  const centre = b.myIndex >= 0 ? b.myIndex : b.rows.length - 1;
  const ladder = b.rows.slice(Math.max(0, centre - 3), centre + 4);
  return (
    <StadiumPage
      topBar={<PageTopBar title="Leaderboard" subtitle="Algiers" />}
      scroll={{ refreshControl: <RefreshControl refreshing={b.board.isRefetching} onRefresh={b.refresh} tintColor={colors.textPrimary} /> }}
    >
      {b.mine ? (
        <View accessible accessibilityLabel={b.me ? `${b.mine.name}, number ${b.me.rank} of ${b.total} in Algiers` : `${b.mine.name}, ${b.unranked ? "Unranked" : "below the top rows"}`} style={{ alignItems: "center", gap: 4, paddingTop: 6 }}>
          <Eyebrow>{b.mine.name}</Eyebrow>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
            <BigNumber value={b.me ? `${rank ?? b.me.rank}` : "–"} size={92} />
            <Text style={{ fontFamily: FONT.heading, fontSize: 24, color: colors.textSecondary, paddingBottom: 14 }}>{b.me ? `/ ${b.total}` : ""}</Text>
          </View>
          <Text style={text.body}>{b.me ? "in Algiers" : b.unranked ? "Unranked until your first verified match" : "Below the rows loaded"}</Text>
        </View>
      ) : null}
      <States b={b}>
        <View>
          <Text accessibilityRole="header" style={[text.section, { marginBottom: 10 }]}>
            {b.me ? "Around you" : "The table"}
          </Text>
          {ladder.map((e, i) => (
            <Animated.View key={e.team.id} entering={FadeInDown.delay(i * 60).springify().damping(16)}>
              {i > 0 ? <GapPill points={ladder[i - 1]!.rating - e.rating} /> : null}
              <Rung e={e} own={e.team.id === b.mine?.id} onPress={() => b.open(e.team.id)} />
            </Animated.View>
          ))}
          {!b.me && b.mine ? (
            <View style={{ marginTop: 12 }}>
              <PinnedOwn b={b} />
            </View>
          ) : null}
        </View>
        {ladder[0]?.rank !== 1 ? (
          <Card style={{ gap: 4, padding: 8 }}>
            <Text accessibilityRole="header" style={[text.section, { fontSize: 18, paddingHorizontal: 8, paddingTop: 6 }]}>Top of the table</Text>
            {b.rows.slice(0, 3).map((e) => (
              <TableRow key={e.team.id} e={e} own={false} dense onPress={() => b.open(e.team.id)} />
            ))}
          </Card>
        ) : null}
        <GhostButton label={full ? "Hide the full table" : `Full table · ${b.rows.length} Teams`} icon={full ? ChevronUp : ChevronDown} onPress={() => setFull(!full)} />
        {full ? (
          <View style={{ gap: 2 }}>
            {b.rows.map((e) => (
              <TableRow key={e.team.id} e={e} own={e.team.id === b.mine?.id} dense onPress={() => b.open(e.team.id)} />
            ))}
          </View>
        ) : null}
      </States>
    </StadiumPage>
  );
}
