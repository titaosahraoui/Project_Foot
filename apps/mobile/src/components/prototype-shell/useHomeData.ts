/**
 * PROTOTYPE: Home's data and destinations, lifted out of HomeScreen so the three directions
 * render the same content. Same queries as Spec 15's Home, plus the unread count for the bell.
 */
import type { MatchSummary, OpponentRecommendation } from "@footconnect/shared";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { Linking, Platform } from "react-native";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth-context";
import { presentActions, type HomeAction } from "../../lib/home-actions";
import { nextScheduledMatch } from "../../lib/next-match";
import { mapsUrl } from "../../lib/place-words";
import { queryKeys } from "../../lib/query-keys";
import { teamsCaptainedBy } from "../../lib/team-summary";

function useNow(): Date {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function useHomeData() {
  const { user } = useAuth();
  // Prototype: the Home stack and the tabs are reached by name, so the navigation stays untyped.
  const nav = useNavigation<any>();
  const now = useNow();

  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const teams = teamsQuery.data ?? [];
  const captainTeams = teamsCaptainedBy(teams, user?.id);
  const isCaptain = captainTeams.length > 0;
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
  const unreadQuery = useQuery({
    queryKey: queryKeys.notificationsBadge,
    queryFn: () => api.getNotifications({ page: 1, pageSize: 1, unread: true }),
    refetchInterval: 15000,
  });
  const invitationsQuery = useQuery({ queryKey: queryKeys.invitations, queryFn: () => api.getInvitations() });

  const all = [
    teamsQuery,
    actionQuery,
    matchesQuery,
    leaderboardQuery,
    historyQuery,
    reliabilityQuery,
    windowsQuery,
    opponentsQuery,
    unreadQuery,
    invitationsQuery,
  ];
  const [refreshing, setRefreshing] = React.useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all(all.filter((q) => !q.isPending || q.isError).map((q) => q.refetch()));
    } finally {
      setRefreshing(false);
    }
  };

  const actions = isCaptain
    ? presentActions(actionQuery.data?.items ?? [], { now, captainTeamCount: captainTeams.length })
    : [];
  const nextMatch = nextScheduledMatch(matchesQuery.data?.items ?? []);
  const rank = leaderboardQuery.data?.items.find((e) => e.team.id === activeTeam?.id)?.rank ?? null;
  const history = historyQuery.data?.items ?? [];
  const opponents = opponentsQuery.data?.items ?? [];

  // PROTOTYPE (#205): pages open in the tab you're in, so Home's links push onto Home's own stack.
  const toPlay = (screen: string, params?: object) => nav.navigate(screen, params);
  const go = {
    action: (action: HomeAction) => {
      const t = action.target;
      switch (t.screen) {
        case "Notifications":
          return nav.navigate("Notifications");
        case "ChallengeDetail":
          return toPlay("ChallengeDetail", { challengeId: t.challengeId });
        case "ChoosePitch":
          return toPlay("ChoosePitch", { challengeId: t.challengeId });
        case "MatchDetail":
          return toPlay("MatchDetail", { matchId: t.matchId });
        case "OutcomeReview":
          return toPlay("OutcomeReview", { outcomeId: t.outcomeId, bookingId: t.bookingId });
      }
    },
    match: (match: MatchSummary) => toPlay("MatchDetail", { matchId: match.id }),
    directions: (match: MatchSummary) => {
      const platform = Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "web";
      void Linking.openURL(
        mapsUrl(
          { label: match.pitch.name, lat: match.pitch.latitude, lng: match.pitch.longitude, address: match.pitch.address },
          platform,
        ),
      );
    },
    publishWindow: () => toPlay("LookingForMatchEditor", { teamId: activeTeam?.id }),
    allOpponents: () =>
      openWindow
        ? toPlay("RecommendedOpponents", {
            availabilityId: openWindow.id,
            teamId: openWindow.teamId,
            availability: openWindow,
          })
        : toPlay("LookingForMatchEditor", { teamId: activeTeam?.id }),
    /** Another Team opens as the Team card sheet, in Home's stack. */
    teamCard: (opponent: OpponentRecommendation) =>
      nav.navigate("TeamCard", { recommendation: opponent, availability: openWindow }),
    actionsSheet: () => nav.navigate("ActionsSheet"),
    notifications: () => nav.navigate("Notifications"),
    // PROTOTYPE (#207): the Leaderboard opens in Home's stack, the tab you're in.
    leaderboard: () => nav.navigate("Leaderboard"),
    createTeam: () => nav.navigate("Teams", { screen: "CreateTeam" }),
    invitations: () => nav.navigate("Teams", { screen: "Invitations" }),
  };

  return {
    now,
    teamsQuery,
    actionQuery,
    matchesQuery,
    windowsQuery,
    opponentsQuery,
    standingPending: [leaderboardQuery, reliabilityQuery, historyQuery].some((q) => q.isPending),
    activeTeam,
    isCaptain,
    isActiveCaptain: Boolean(activeTeam && captainTeams.includes(activeTeam)),
    actions,
    nextMatch,
    rank,
    reliability: reliabilityQuery.data,
    history,
    openWindow,
    opponents,
    opponentsLoading: Boolean(openWindow) && opponentsQuery.isPending,
    unread: unreadQuery.data?.unreadCount ?? 0,
    invitations: invitationsQuery.data?.length ?? 0,
    refreshing,
    refresh,
    go,
  };
}

export type HomeData = ReturnType<typeof useHomeData>;
