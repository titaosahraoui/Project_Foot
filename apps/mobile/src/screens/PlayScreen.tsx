import { LargeTitle, ListRow, ScreenState } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  CaptainOnlyAlert,
  ChallengeRow,
  ChallengesEmpty,
  ChallengeTabs,
  useChallengeLists,
  useOpponentCounts,
  WindowRow,
} from "../components/matchmaking";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { FORMAT_LABEL } from "../lib/booking-flow";
import { bookStepFor, type ChallengeSide } from "../lib/challenge-words";
import { nextScheduledMatches } from "../lib/next-match";
import { queryKeys } from "../lib/query-keys";
import { teamsCaptainedBy } from "../lib/team-summary";
import { formatWhenRange } from "../lib/time-words";
import { orderWindows } from "../lib/window-list";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "PlayHome">;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-2">
      <Text accessibilityRole="header" className="font-sans-semibold text-foreground text-lg">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Play: the hub for the loop. Find an opponent, then availability, challenges and the next matches. */
export function PlayScreen({ navigation }: Props) {
  const { user } = useAuth();
  const [tab, setTab] = React.useState<ChallengeSide>("received");
  const [refreshing, setRefreshing] = React.useState(false);
  const now = new Date();

  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const windowsQuery = useQuery({ queryKey: queryKeys.myAvailability, queryFn: () => api.getMyAvailability() });
  const queueQuery = useQuery({ queryKey: queryKeys.actionQueue, queryFn: () => api.getViewerActionQueue() });
  const lists = useChallengeLists({ pageSize: 3 });
  // Home's request, so the two screens share one cache entry.
  const matchesQuery = useQuery({
    queryKey: queryKeys.myMatches("upcoming", { pageSize: 10 }),
    queryFn: () => api.getMyMatches({ page: 1, pageSize: 10, state: "upcoming" }),
  });

  const isCaptain = teamsCaptainedBy(teamsQuery.data ?? [], user?.id).length > 0;
  const { open, past } = orderWindows(windowsQuery.data ?? [], now);
  const nextWindow = open[0];
  const counts = useOpponentCounts(open);
  const current = tab === "received" ? lists.received : lists.sent;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        teamsQuery.refetch(),
        windowsQuery.refetch(),
        queueQuery.refetch(),
        lists.received.refetch(),
        lists.sent.refetch(),
        matchesQuery.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const openWindow = (w: NonNullable<typeof nextWindow>) =>
    navigation.navigate("RecommendedOpponents", { availabilityId: w.id, teamId: w.teamId, availability: w });
  const findOpponent = () => (nextWindow ? openWindow(nextWindow) : navigation.navigate("LookingForMatchEditor", undefined));

  const availability = (() => {
    if (windowsQuery.isPending) return <ScreenState state="loading" />;
    if (windowsQuery.isError) return <ScreenState state="error" onRetry={() => void windowsQuery.refetch()} />;
    return (
      <View>
        {open.length === 0 ? (
          <ScreenState
            state="empty"
            title="No open window"
            message={isCaptain ? "Publish a window to get opponents." : "Your Captain publishes the Team's windows."}
          />
        ) : null}
        {open.map((w) => (
          <View key={w.id}>
            <WindowRow window={w} now={now} opponentCount={counts.get(w.id)} onPress={() => openWindow(w)} />
            <Separator />
          </View>
        ))}
        {isCaptain ? (
          <>
            <ListRow title="New window" onPress={() => navigation.navigate("LookingForMatchEditor", undefined)} />
            <Separator />
          </>
        ) : null}
        {past.length > 0 ? (
          <ListRow
            title="Past windows"
            meta={[`${past.length} ${past.length === 1 ? "window" : "windows"}`]}
            onPress={() => navigation.navigate("LookingForMatchList")}
          />
        ) : null}
      </View>
    );
  })();

  const challenges = (() => {
    if (current.isPending) return <ScreenState state="loading" />;
    if (current.isError) return <ScreenState state="error" onRetry={() => void current.refetch()} />;
    return (
      <View>
        {current.data.items.length === 0 ? <ChallengesEmpty side={tab} /> : null}
        {current.data.items.map((c) => (
          <View key={c.id}>
            <ChallengeRow
              challenge={c}
              side={tab}
              now={now}
              book={bookStepFor(queueQuery.data?.items, c.id)}
              onPress={() => navigation.navigate("ChallengeDetail", { challengeId: c.id })}
            />
            <Separator />
          </View>
        ))}
        <ListRow title="All challenges" onPress={() => navigation.navigate("Challenges", { tab })} />
      </View>
    );
  })();

  const matches = (() => {
    if (matchesQuery.isPending) return <ScreenState state="loading" />;
    if (matchesQuery.isError) return <ScreenState state="error" onRetry={() => void matchesQuery.refetch()} />;
    const next = nextScheduledMatches(matchesQuery.data.items, 2);
    return (
      <View>
        {next.length === 0 ? (
          <ScreenState
            state="empty"
            title="No match scheduled"
            message="A match appears here once the Pitch Owner confirms its Booking."
          />
        ) : null}
        {next.map((m) => (
          <View key={m.id}>
            <ListRow
              title={`${m.homeTeam.name} v ${m.awayTeam.name}`}
              meta={[formatWhenRange(m.startAt, m.endAt, now), FORMAT_LABEL[m.format], m.pitch.name].filter(Boolean)}
              onPress={() => navigation.navigate("MatchDetail", { matchId: m.id })}
            />
            <Separator />
          </View>
        ))}
        <ListRow title="All matches" onPress={() => navigation.navigate("UpcomingMatches")} />
      </View>
    );
  })();

  return (
    // SafeAreaView ignores className on native, so it takes style; the ScrollView carries the theme.
    <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
      <ScrollView
        className="bg-background flex-1"
        contentContainerClassName="gap-8 px-4 pb-10 pt-4"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />
        }
      >
        <View className="gap-4">
          <LargeTitle title="Play" />
          {isCaptain ? (
            <Button className="h-auto min-h-12 w-full" onPress={findOpponent}>
              <Text>Find an opponent</Text>
            </Button>
          ) : teamsQuery.isSuccess && (teamsQuery.data?.length ?? 0) > 0 ? (
            <CaptainOnlyAlert />
          ) : null}
        </View>

        <Section title="Availability">{availability}</Section>

        <Section title="Challenges">
          <ChallengeTabs
            value={tab}
            onChange={setTab}
            received={lists.received.data?.total}
            sent={lists.sent.data?.total}
          />
          {challenges}
        </Section>

        <Section title="Matches">{matches}</Section>
      </ScrollView>
    </SafeAreaView>
  );
}
