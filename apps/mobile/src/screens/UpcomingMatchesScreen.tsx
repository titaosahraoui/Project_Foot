import { ListRow, ScreenState } from "@/components/screen";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import type { MatchSummary, RatingHistoryEntry } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQueries, useQuery } from "@tanstack/react-query";
import * as React from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { api } from "../lib/api";
import { matchStatusWords } from "../lib/match-page";
import { pastMatchWords } from "../lib/match-results";
import { queryKeys } from "../lib/query-keys";
import { formatDay, formatWhenRange } from "../lib/time-words";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "UpcomingMatches">;
type Tab = "upcoming" | "past";

const PAGE = { pageSize: 50 } as const;

/**
 * Matches: Upcoming and Past under one title. A past match gives its score, its result from
 * the viewer's side and the Elo change at the time, from the viewer's Team's rating history.
 */
export function UpcomingMatchesScreen({ navigation }: Props) {
  const [tab, setTab] = React.useState<Tab>("upcoming");
  const [refreshing, setRefreshing] = React.useState(false);
  const now = new Date();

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

  const upcomingRow = (m: MatchSummary) => (
    <ListRow
      title={`${m.homeTeam.name} v ${m.awayTeam.name}`}
      meta={[formatWhenRange(m.startAt, m.endAt, now), m.pitch.name]}
      status={matchStatusWords(m.status)}
      onPress={() => open(m)}
    />
  );

  const pastRow = (m: MatchSummary) => {
    const side = mine.has(m.homeTeamId) ? "home" : mine.has(m.awayTeamId) ? "away" : null;
    const opponent = side === "away" ? m.homeTeam.name : m.awayTeam.name;
    const title = side ? opponent : `${m.homeTeam.name} v ${m.awayTeam.name}`;
    const teamId = side === "home" ? m.homeTeamId : side === "away" ? m.awayTeamId : undefined;
    const entry = teamId ? entryFor.get(`${m.id}:${teamId}`) : undefined;
    if (!side || !entry) {
      return (
        <ListRow
          title={title}
          meta={[formatDay(m.startAt, now), m.pitch.name]}
          status={matchStatusWords(m.status)}
          onPress={() => open(m)}
        />
      );
    }
    const words = pastMatchWords(entry, side);
    return (
      <ListRow
        title={title}
        meta={[
          formatDay(m.startAt, now),
          words.score ? `${words.result} ${words.score}` : words.resultLabel,
          words.elo,
        ]}
        onPress={() => open(m)}
      />
    );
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
      <View>
        {items.map((m) => (
          <View key={m.id}>
            {tab === "upcoming" ? upcomingRow(m) : pastRow(m)}
            <Separator />
          </View>
        ))}
      </View>
    );
  })();

  return (
    <ScrollView
      className="bg-transparent flex-1"
      contentContainerClassName="gap-4 px-4 pb-10 pt-4"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.brand}
          colors={[colors.brand]}
        />
      }
    >
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList className="h-auto min-h-12 w-full">
          <TabsTrigger value="upcoming" className="min-h-11 flex-1">
            <Text>Upcoming</Text>
          </TabsTrigger>
          <TabsTrigger value="past" className="min-h-11 flex-1">
            <Text>Past</Text>
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {body}
    </ScrollView>
  );
}
