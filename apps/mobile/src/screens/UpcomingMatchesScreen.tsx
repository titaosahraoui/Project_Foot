import { ScreenState } from "@/components/screen";
import { Entrance, raisedSurface, Segmented } from "@/components/stadium";
import type { MatchSummary, RatingHistoryEntry } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQueries, useQuery } from "@tanstack/react-query";
import * as React from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { MatchRow } from "../components/match";
import { api } from "../lib/api";
import { pastMatchWords } from "../lib/match-results";
import { queryKeys } from "../lib/query-keys";
import { useNow } from "../lib/use-now";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "UpcomingMatches">;
type Tab = "upcoming" | "past";

const PAGE = { pageSize: 50 } as const;

/**
 * Matches: Upcoming and Past behind a switch. Each row has the kick-off big, both crests, the
 * Pitch and the status. A past match adds its score, its result from the viewer's side and the
 * Elo change at the time, from the viewer's Team's rating history.
 */
export function UpcomingMatchesScreen({ navigation }: Props) {
  const [tab, setTab] = React.useState<Tab>("upcoming");
  const [refreshing, setRefreshing] = React.useState(false);
  const now = useNow();

  const matchesQuery = useQuery({
    queryKey: queryKeys.myMatches(tab, PAGE),
    queryFn: () => api.getMyMatches({ page: 1, pageSize: PAGE.pageSize, state: tab }),
  });
  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const myTeamIds = (teamsQuery.data ?? []).map((t) => t.id);
  const histories = useQueries({
    queries: myTeamIds.map((teamId) => ({
      queryKey: queryKeys.teamRatingHistory(teamId, PAGE),
      queryFn: () => api.getTeamRatingHistory(teamId, { page: 1, pageSize: PAGE.pageSize }),
      enabled: tab === "past",
    })),
  });

  // One entry per match and Team: the viewer's Team's own change.
  const entryFor = new Map<string, RatingHistoryEntry>();
  for (const h of histories) {
    for (const e of h.data?.items ?? []) entryFor.set(`${e.matchId}:${e.teamId}`, e);
  }
  const mine = new Set(myTeamIds);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        matchesQuery.refetch(),
        teamsQuery.refetch(),
        ...histories.map((h) => h.refetch()),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const open = (m: MatchSummary) => navigation.navigate("MatchDetail", { matchId: m.id });

  /** A past match's result from the viewer's side: "Win 3–1 · +12 Elo to 1023". */
  const pastDetail = (m: MatchSummary): string | undefined => {
    const side = mine.has(m.homeTeamId) ? "home" : mine.has(m.awayTeamId) ? "away" : null;
    const teamId = side === "home" ? m.homeTeamId : side === "away" ? m.awayTeamId : undefined;
    const entry = teamId ? entryFor.get(`${m.id}:${teamId}`) : undefined;
    if (!side || !entry) return undefined;
    const words = pastMatchWords(entry, side);
    return [words.score ? `${words.resultLabel} ${words.score}` : words.resultLabel, words.elo].join(" · ");
  };

  const body = (() => {
    if (matchesQuery.isPending) return <ScreenState state="loading" />;
    if (matchesQuery.isError)
      return <ScreenState state="error" onRetry={() => void matchesQuery.refetch()} />;
    const items = matchesQuery.data.items;
    if (items.length === 0) {
      return tab === "upcoming" ? (
        <ScreenState
          state="empty"
          title="No match coming up"
          message="Publish when your Team can play to get recommended opponents."
          action={{
            label: "Find an opponent",
            onPress: () => navigation.navigate("LookingForMatchList"),
          }}
        />
      ) : (
        <ScreenState
          state="empty"
          title="No past match yet"
          message="Matches you've played show here with their score."
        />
      );
    }
    return (
      <Entrance>
        <View style={[raisedSurface, { paddingVertical: 4, overflow: "hidden" }]}>
          {items.map((m, i) => (
            <MatchRow
              key={m.id}
              match={m}
              now={now}
              first={i === 0}
              {...(tab === "past" ? { detail: pastDetail(m) } : {})}
              onPress={() => open(m)}
            />
          ))}
        </View>
      </Entrance>
    );
  })();

  return (
    <ScrollView
      className="bg-transparent flex-1"
      contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 16 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.brand}
          colors={[colors.brand]}
        />
      }
    >
      <Segmented
        segments={[
          { value: "upcoming", label: "Upcoming" },
          { value: "past", label: "Past" },
        ]}
        value={tab}
        onChange={setTab}
      />
      {body}
    </ScrollView>
  );
}
