import { ListRow, ScreenState } from "@/components/screen";
import { Button, Entrance, TOP_BAR_HEIGHT } from "@/components/stadium";
import { Skeleton } from "@/components/stadium/motion";
import type { MatchSummary, OpponentRecommendation } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { Linking, Platform, RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActionDeck, HomeTitle, NextMatchCard, SectionHeading, StandingBoard, WindowOpponents } from "../components/home";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { actionDeck, presentActions, type HomeAction } from "../lib/home-actions";
import { nextScheduledMatch } from "../lib/next-match";
import { mapsUrl } from "../lib/place-words";
import { queryKeys } from "../lib/query-keys";
import { useNow } from "../lib/use-now";
import { teamStanding } from "../lib/division-standing";
import { getRatingDisplay } from "../lib/rating-display";
import { lastChange, rankWords, recentForm } from "../lib/standing";
import { yourLevelFrom } from "../lib/strength-words";
import { floatingBarInset } from "../lib/tab-bar";
import { activeTeam as pickActiveTeam, teamsCaptainedBy } from "../lib/team-summary";
import { FONT } from "../theme/font-names";
import type { HomeStackParamList } from "../navigation";

const cardSkeleton = <Skeleton className="h-40 w-full rounded-xl" />;

/**
 * Home: the standing as a scoreboard, what needs your action as a deck, the next match as a
 * matchday card, and the open window's opponents (Captains only). It scrolls under the glass top
 * bar and the floating tab bar. Every link opens in Home's stack.
 */
export function HomeScreen() {
  const { user } = useAuth();
  const nav = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const insets = useSafeAreaInsets();
  const now = useNow();

  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const teams = teamsQuery.data ?? [];
  const captainTeams = teamsCaptainedBy(teams, user?.id);
  const isCaptain = captainTeams.length > 0;
  // The active Team, by the rule the Team tab shares (`activeTeam` in lib/team-summary.ts).
  const activeTeam = pickActiveTeam(teams, user?.id);
  const teamId = activeTeam?.id ?? "";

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
  const ratingQuery = useQuery({
    queryKey: queryKeys.teamRating(teamId),
    queryFn: () => api.getTeamRating(teamId),
    enabled: Boolean(activeTeam),
  });
  // The first page of the rating history gives the last change and the form.
  const historyQuery = useQuery({
    queryKey: queryKeys.teamRatingHistory(teamId, { pageSize: 5 }),
    queryFn: () => api.getTeamRatingHistory(teamId, { page: 1, pageSize: 5 }),
    enabled: Boolean(activeTeam),
  });
  const reliabilityQuery = useQuery({
    queryKey: queryKeys.teamReliability(teamId),
    queryFn: () => api.getTeamReliability(teamId),
    enabled: Boolean(activeTeam),
  });
  // Opponents are Captain-only: the API refuses recommendations to a Player.
  const windowsQuery = useQuery({
    queryKey: queryKeys.myAvailability,
    queryFn: () => api.getMyAvailability(),
    enabled: isCaptain,
  });
  // The active Team's next open window: its opponents are measured against the active Team's Strength.
  const openWindow = (windowsQuery.data ?? [])
    .filter((w) => w.teamId === activeTeam?.id && w.status === "OPEN" && Date.parse(w.endAt) > now.getTime())
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))[0];
  const opponentsQuery = useQuery({
    queryKey: queryKeys.recommendations(openWindow?.id ?? "", { page: 1, pageSize: 3 }),
    queryFn: () => api.getRecommendations(openWindow!.id, { page: 1, pageSize: 3 }),
    // Play loads the windows for a Player too, into the same cache entry.
    enabled: isCaptain && Boolean(openWindow),
  });
  const yourLevel = yourLevelFrom(opponentsQuery.data?.yourStrength, activeTeam);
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
        ratingQuery,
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

  const rating = getRatingDisplay(activeTeam?.competitive);
  const rank = rankWords({ rank: ratingQuery.data?.rank, rankedTeamsCount: ratingQuery.data?.rankedTeamsCount });
  const history = historyQuery.data?.items ?? [];
  const isActiveCaptain = Boolean(activeTeam) && captainTeams.includes(activeTeam!);

  // The top bar carries the Team's mark, Elo and Rank next to the bell.
  // An Unranked Team shows "Unranked" in place of both its Elo and its Rank.
  const titleDetails = [
    rating.isRated ? `${rating.label} Elo` : "Unranked",
    ratingQuery.data?.rank ? `Rank ${rank.value}` : undefined,
    isActiveCaptain ? "Captain" : undefined,
  ].filter((d): d is string => Boolean(d));
  const titleKey = titleDetails.join("|");
  React.useLayoutEffect(() => {
    nav.setOptions({
      title: activeTeam?.name ?? "Home",
      headerTitle: activeTeam ? () => <HomeTitle team={activeTeam} details={titleDetails} /> : undefined,
    });
    // titleKey stands for titleDetails, which is a new array each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav, activeTeam, titleKey]);

  const actions = isCaptain
    ? presentActions(actionQuery.data?.items ?? [], { now, captainTeamCount: captainTeams.length })
    : [];
  const deck = actionDeck(actions);
  const nextMatch = nextScheduledMatch(matchesQuery.data?.items ?? []);

  const openAction = (action: HomeAction) => {
    const target = action.target;
    switch (target.screen) {
      case "Notifications":
        nav.navigate("Notifications");
        return;
      case "ChallengeDetail":
        nav.navigate("ChallengeDetail", { challengeId: target.challengeId });
        return;
      case "ChoosePitch":
        nav.navigate("ChoosePitch", { challengeId: target.challengeId });
        return;
      case "MatchDetail":
        nav.navigate("MatchDetail", { matchId: target.matchId });
        return;
      case "OutcomeReview":
        nav.navigate("OutcomeReview", { outcomeId: target.outcomeId, bookingId: target.bookingId });
        return;
    }
  };

  const openMatch = (match: MatchSummary) => nav.navigate("MatchDetail", { matchId: match.id });
  const openDirections = (match: MatchSummary) => {
    const platform = Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "web";
    void Linking.openURL(
      mapsUrl(
        { label: match.pitch.name, lat: match.pitch.latitude, lng: match.pitch.longitude, address: match.pitch.address },
        platform,
      ),
    );
  };
  const publishWindow = () => nav.navigate("LookingForMatchEditor", { teamId: activeTeam?.id });
  const seeOpponents = () => {
    if (!openWindow) return publishWindow();
    nav.navigate("RecommendedOpponents", { availabilityId: openWindow.id, teamId: openWindow.teamId, availability: openWindow });
  };
  const openOpponent = (opponent: OpponentRecommendation) => {
    if (openWindow) nav.navigate("TeamCard", { recommendation: opponent, window: openWindow, yourLevel });
  };

  // "Find an opponent" appears once: the deck's lime card when nothing is due, otherwise an
  // outline button in an empty Next match card.
  const findOpponentInCard = isCaptain && actions.length > 0;

  const topInset = insets.top + TOP_BAR_HEIGHT;

  return (
    <ScrollView
      className="flex-1 bg-transparent"
      contentContainerStyle={{ paddingTop: topInset + 16, paddingBottom: floatingBarInset(insets.bottom) + 24, paddingHorizontal: 16, gap: 26 }}
      scrollIndicatorInsets={{ top: TOP_BAR_HEIGHT, bottom: floatingBarInset(0) }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.brand}
          colors={[colors.brand]}
          progressViewOffset={topInset}
        />
      }
    >
      {teamsQuery.isPending ? (
        <ScreenState state="loading" skeleton={cardSkeleton} />
      ) : teamsQuery.isError ? (
        <ScreenState state="error" onRetry={() => void teamsQuery.refetch()} />
      ) : !activeTeam ? (
        <View style={{ gap: 14 }}>
          <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 40, textTransform: "uppercase", color: colors.textPrimary }}>
            No Team yet
          </Text>
          <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
            Create a Team to publish windows and play ranked matches, or join one from an invitation.
          </Text>
          <Button variant="lime" label="Create a Team" onPress={() => nav.navigate("CreateTeam")} />
          <ListRow
            title="Invitations"
            meta={[
              invitationsQuery.data && invitationsQuery.data.length > 0 ? `${invitationsQuery.data.length} waiting` : "None waiting",
            ]}
            onPress={() => nav.navigate("Invitations")}
          />
        </View>
      ) : (
        <>
          <Entrance index={0}>
            {ratingQuery.isError || historyQuery.isError || reliabilityQuery.isError ? (
              <ScreenState
                state="error"
                onRetry={() =>
                  [ratingQuery, historyQuery, reliabilityQuery].filter((q) => q.isError).forEach((q) => void q.refetch())
                }
              />
            ) : ratingQuery.isPending || historyQuery.isPending || reliabilityQuery.isPending ? (
              <ScreenState state="loading" skeleton={cardSkeleton} />
            ) : (
              <StandingBoard
                standing={teamStanding(activeTeam.competitive)}
                change={lastChange(history)}
                rank={rank}
                form={recentForm(history)}
                record={{
                  wins: activeTeam.competitive?.wins ?? 0,
                  draws: activeTeam.competitive?.draws ?? 0,
                  losses: activeTeam.competitive?.losses ?? 0,
                }}
                reliability={reliabilityQuery.data?.percentage ?? null}
                onPress={() => nav.navigate("Leaderboard")}
              />
            )}
          </Entrance>

          {isCaptain ? (
            <Entrance index={1}>
              {actionQuery.isPending ? (
                <ScreenState state="loading" skeleton={cardSkeleton} />
              ) : actionQuery.isError ? (
                <View style={{ gap: 10 }}>
                  <SectionHeading>Needs your action</SectionHeading>
                  <ScreenState state="error" onRetry={() => void actionQuery.refetch()} />
                </View>
              ) : (
                <ActionDeck cards={deck} dueCount={actions.length} onOpen={openAction} onFindOpponent={seeOpponents} />
              )}
            </Entrance>
          ) : null}

          <Entrance index={2}>
            {matchesQuery.isPending ? (
              <ScreenState state="loading" skeleton={cardSkeleton} />
            ) : matchesQuery.isError ? (
              <View style={{ gap: 10 }}>
                <SectionHeading>Next match</SectionHeading>
                <ScreenState state="error" onRetry={() => void matchesQuery.refetch()} />
              </View>
            ) : (
              <NextMatchCard
                match={nextMatch}
                now={now}
                onOpen={openMatch}
                onSetLineup={openMatch}
                onDirections={openDirections}
                onFindOpponent={findOpponentInCard ? seeOpponents : undefined}
              />
            )}
          </Entrance>

          {isCaptain ? (
            <Entrance index={3}>
              {windowsQuery.isPending ? (
                <ScreenState state="loading" />
              ) : windowsQuery.isError ? (
                <View style={{ gap: 10 }}>
                  <SectionHeading>Opponents for your window</SectionHeading>
                  <ScreenState state="error" onRetry={() => void windowsQuery.refetch()} />
                </View>
              ) : (
                <WindowOpponents
                  window={openWindow}
                  opponents={opponentsQuery.data?.items}
                  yourLevel={yourLevel}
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
              )}
            </Entrance>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}
