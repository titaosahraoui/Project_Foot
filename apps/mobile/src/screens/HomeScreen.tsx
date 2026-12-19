import { LargeTitle, ListRow, ScreenState } from "@/components/screen";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import type { MatchSummary, OpponentRecommendation } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { Linking, Platform, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ActionList, NextMatchCard, SectionTitle, TeamCard, WindowOpponents } from "../components/home";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { presentActions, type HomeAction } from "../lib/home-actions";
import { nextScheduledMatch } from "../lib/next-match";
import { mapsUrl } from "../lib/place-words";
import { queryKeys } from "../lib/query-keys";
import { teamsCaptainedBy } from "../lib/team-summary";
import { HomeBoard, HomeHub, HomeStadium, useHomeData, useShellVariant } from "../components/prototype-shell";

/** The current time, moved on every half minute so deadlines drop off while the screen is open. */
function useNow(): Date {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

const cardSkeleton = <Skeleton className="h-40 w-full rounded-xl" />;

function HomeToday() {
  const { user } = useAuth();
  // Prototype: Notifications now lives in Home's stack, so the tab types no longer list it.
  const nav = useNavigation<NavigationProp<any>>();
  const now = useNow();

  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const teams = teamsQuery.data ?? [];
  const captainTeams = teamsCaptainedBy(teams, user?.id);
  const isCaptain = captainTeams.length > 0;
  // The active Team is the first one the viewer captains, otherwise the first Team.
  const activeTeam = captainTeams[0] ?? teams[0];

  const actionQuery = useQuery({
    queryKey: queryKeys.actionQueue,
    queryFn: () => api.getViewerActionQueue(),
    enabled: isCaptain,
    refetchInterval: 15000,
  });
  const matchesQuery = useQuery({
    queryKey: queryKeys.myMatches("upcoming", { pageSize: 10 }),
    queryFn: () => api.getMyMatches({ page: 1, pageSize: 10, state: "upcoming" }),
    enabled: Boolean(activeTeam),
  });
  const leaderboardQuery = useQuery({
    queryKey: queryKeys.leaderboard("algiers", { pageSize: 50 }),
    queryFn: () => api.getLeaderboard({ area: "algiers", page: 1, pageSize: 50 }),
    enabled: Boolean(activeTeam),
  });
  const historyQuery = useQuery({
    queryKey: queryKeys.teamRatingHistory(activeTeam?.id ?? "", { pageSize: 5 }),
    queryFn: () => api.getTeamRatingHistory(activeTeam!.id, { page: 1, pageSize: 5 }),
    enabled: Boolean(activeTeam),
  });
  const reliabilityQuery = useQuery({
    queryKey: queryKeys.teamReliability(activeTeam?.id ?? ""),
    queryFn: () => api.getTeamReliability(activeTeam!.id),
    enabled: Boolean(activeTeam),
  });
  const windowsQuery = useQuery({
    queryKey: queryKeys.myAvailability,
    queryFn: () => api.getMyAvailability(),
    enabled: isCaptain,
  });
  const openWindow = (windowsQuery.data ?? [])
    .filter((w) => w.status === "OPEN" && Date.parse(w.endAt) > now.getTime())
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))[0];
  const opponentsQuery = useQuery({
    queryKey: queryKeys.recommendations(openWindow?.id ?? "", { page: 1, pageSize: 3 }),
    queryFn: () => api.getRecommendations(openWindow!.id, { page: 1, pageSize: 3 }),
    enabled: Boolean(openWindow),
  });
  const invitationsQuery = useQuery({
    queryKey: queryKeys.invitations,
    queryFn: () => api.getInvitations(),
    enabled: teamsQuery.isSuccess && teams.length === 0,
  });

  const [refreshing, setRefreshing] = React.useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      const queries = [
        teamsQuery,
        actionQuery,
        matchesQuery,
        leaderboardQuery,
        historyQuery,
        reliabilityQuery,
        windowsQuery,
        opponentsQuery,
        invitationsQuery,
      ];
      await Promise.all(queries.filter((q) => !q.isPending || q.isError).map((q) => q.refetch()));
    } finally {
      setRefreshing(false);
    }
  };

  // Your Team reads its rank, reliability and last change together, so it waits for all three.
  const teamStanding = [leaderboardQuery, reliabilityQuery, historyQuery];

  const actions = isCaptain
    ? presentActions(actionQuery.data?.items ?? [], { now, captainTeamCount: captainTeams.length })
    : [];
  const nextMatch = nextScheduledMatch(matchesQuery.data?.items ?? []);
  const rank = leaderboardQuery.data?.items.find((e) => e.team.id === activeTeam?.id)?.rank ?? null;

  const openAction = (action: HomeAction) => {
    const target = action.target;
    switch (target.screen) {
      case "Notifications":
        nav.navigate("Notifications");
        return;
      case "ChallengeDetail":
        nav.navigate("Play", { screen: "ChallengeDetail", params: { challengeId: target.challengeId }, initial: false });
        return;
      case "ChoosePitch":
        nav.navigate("Play", { screen: "ChoosePitch", params: { challengeId: target.challengeId }, initial: false });
        return;
      case "MatchDetail":
        nav.navigate("Play", { screen: "MatchDetail", params: { matchId: target.matchId }, initial: false });
        return;
      case "OutcomeReview":
        nav.navigate("Play", {
          screen: "OutcomeReview",
          params: { outcomeId: target.outcomeId, bookingId: target.bookingId },
          initial: false,
        });
        return;
    }
  };

  const openMatch = (match: MatchSummary) =>
    nav.navigate("Play", { screen: "MatchDetail", params: { matchId: match.id }, initial: false });
  const openDirections = (match: MatchSummary) => {
    const platform = Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "web";
    void Linking.openURL(
      mapsUrl(
        { label: match.pitch.name, lat: match.pitch.latitude, lng: match.pitch.longitude, address: match.pitch.address },
        platform,
      ),
    );
  };
  const publishWindow = () =>
    nav.navigate("Play", { screen: "LookingForMatchEditor", params: { teamId: activeTeam?.id }, initial: false });
  const seeOpponents = () => {
    if (!openWindow) return publishWindow();
    nav.navigate("Play", {
      screen: "RecommendedOpponents",
      params: { availabilityId: openWindow.id, teamId: openWindow.teamId, availability: openWindow },
      initial: false,
    });
  };
  const openOpponent = (opponent: OpponentRecommendation) =>
    nav.navigate("Play", { screen: "TeamDetail", params: { teamId: opponent.team.id }, initial: false });

  // "Find an opponent" appears once: the lime button under the title when nothing is due,
  // otherwise an outline button in an empty Next match card.
  const actionsSettled = actionQuery.isSuccess;
  const findOpponentUnderTitle = isCaptain && actionsSettled && actions.length === 0;
  const findOpponentInCard = isCaptain && actions.length > 0;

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
        {teamsQuery.isPending ? (
          <ScreenState state="loading" skeleton={<Skeleton className="h-10 w-2/3" />} />
        ) : teamsQuery.isError ? (
          <ScreenState state="error" onRetry={() => void teamsQuery.refetch()} />
        ) : !activeTeam ? (
          <View className="gap-4">
            <LargeTitle title="Home" />
            <ScreenState
              state="empty"
              title="You're not in a Team yet"
              message="Create a Team to publish windows and play ranked matches, or join one from an invitation."
              action={{ label: "Create a Team", onPress: () => nav.navigate("Teams", { screen: "CreateTeam" }) }}
            />
            <ListRow
              title="Invitations"
              meta={[
                invitationsQuery.data && invitationsQuery.data.length > 0
                  ? `${invitationsQuery.data.length} waiting`
                  : "None waiting",
              ]}
              onPress={() => nav.navigate("Teams", { screen: "Invitations" })}
            />
          </View>
        ) : (
          <>
            <View className="gap-4">
              <LargeTitle
                title={activeTeam.name}
                badge={
                  captainTeams.includes(activeTeam) ? (
                    <Badge variant="secondary">
                      <Text>Captain</Text>
                    </Badge>
                  ) : undefined
                }
              />
              {findOpponentUnderTitle ? (
                <Button className="h-auto min-h-12 w-full" onPress={seeOpponents}>
                  <Text>Find an opponent</Text>
                </Button>
              ) : null}
            </View>

            {isCaptain ? (
              actionQuery.isPending ? (
                <ScreenState state="loading" skeleton={cardSkeleton} />
              ) : actionQuery.isError ? (
                <View className="gap-3">
                  <SectionTitle>Needs your action</SectionTitle>
                  <ScreenState state="error" onRetry={() => void actionQuery.refetch()} />
                </View>
              ) : (
                <ActionList actions={actions} onOpen={openAction} />
              )
            ) : null}

            {matchesQuery.isPending ? (
              <ScreenState state="loading" skeleton={cardSkeleton} />
            ) : matchesQuery.isError ? (
              <View className="gap-3">
                <SectionTitle>Next match</SectionTitle>
                <ScreenState state="error" onRetry={() => void matchesQuery.refetch()} />
              </View>
            ) : (
              <NextMatchCard
                match={nextMatch}
                now={now}
                onSetLineup={openMatch}
                onDirections={openDirections}
                onFindOpponent={findOpponentInCard ? seeOpponents : undefined}
              />
            )}

            {teamStanding.some((q) => q.isError) ? (
              <View className="gap-3">
                <SectionTitle>Your Team</SectionTitle>
                <ScreenState
                  state="error"
                  onRetry={() => teamStanding.filter((q) => q.isError).forEach((q) => void q.refetch())}
                />
              </View>
            ) : teamStanding.some((q) => q.isPending) ? (
              <ScreenState state="loading" skeleton={cardSkeleton} />
            ) : (
              <TeamCard
                competitive={activeTeam.competitive}
                rank={rank}
                reliability={reliabilityQuery.data}
                latest={historyQuery.data?.items[0]}
                onLeaderboard={() => nav.navigate("Teams", { screen: "Leaderboard" })}
              />
            )}

            {isCaptain ? (
              windowsQuery.isPending ? (
                <ScreenState state="loading" />
              ) : windowsQuery.isError ? (
                <View className="gap-3">
                  <SectionTitle>Opponents for your window</SectionTitle>
                  <ScreenState state="error" onRetry={() => void windowsQuery.refetch()} />
                </View>
              ) : (
                <WindowOpponents
                  window={openWindow}
                  opponents={opponentsQuery.data?.items}
                  now={now}
                  status={
                    opponentsQuery.isPending ? (
                      <ScreenState state="loading" />
                    ) : opponentsQuery.isError ? (
                      <ScreenState state="error" onRetry={() => void opponentsQuery.refetch()} />
                    ) : undefined
                  }
                  onOpenOpponent={openOpponent}
                  onSeeAll={seeOpponents}
                  onPublish={publishWindow}
                />
              )
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** PROTOTYPE (Spec 16): Home renders the direction the switcher picks; "0" is Spec 15's Home, unchanged. */
export function HomeScreen() {
  const { variant } = useShellVariant();
  return variant === "0" ? <HomeToday /> : <PrototypeHome variant={variant} />;
}

function PrototypeHome({ variant }: { variant: "A" | "B" | "C" }) {
  const d = useHomeData();
  if (variant === "B") return <HomeHub d={d} />;
  if (variant === "C") return <HomeBoard d={d} />;
  return <HomeStadium d={d} />;
}