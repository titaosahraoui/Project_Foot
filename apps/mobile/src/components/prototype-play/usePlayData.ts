/** PROTOTYPE: Play's data, the same queries as Spec 15's Play plus opponents for the next window. */
import type { TeamAvailability } from "@footconnect/shared";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { useChallengeLists, useOpponentCounts } from "../matchmaking";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth-context";
import { nextScheduledMatches } from "../../lib/next-match";
import { queryKeys } from "../../lib/query-keys";
import { teamsCaptainedBy } from "../../lib/team-summary";
import { orderWindows } from "../../lib/window-list";

export function usePlayData() {
  const { user } = useAuth();
  const nav = useNavigation<any>();
  const now = new Date();
  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const windowsQuery = useQuery({ queryKey: queryKeys.myAvailability, queryFn: () => api.getMyAvailability() });
  const queueQuery = useQuery({ queryKey: queryKeys.actionQueue, queryFn: () => api.getViewerActionQueue() });
  const lists = useChallengeLists({ pageSize: 10 });
  const matchesQuery = useQuery({
    queryKey: queryKeys.myMatches("upcoming", { pageSize: 10 }),
    queryFn: () => api.getMyMatches({ page: 1, pageSize: 10, state: "upcoming" }),
  });

  const teams = teamsQuery.data ?? [];
  const captainTeams = teamsCaptainedBy(teams, user?.id);
  const isCaptain = captainTeams.length > 0;
  const team = captainTeams[0] ?? teams[0];
  const { open, past } = orderWindows(windowsQuery.data ?? [], now);
  const [windowId, setWindowId] = React.useState<string | null>(null);
  const window: TeamAvailability | undefined = open.find((w) => w.id === windowId) ?? open[0];
  const counts = useOpponentCounts(open);
  const opponentsQuery = useQuery({
    queryKey: queryKeys.recommendations(window?.id ?? "", { page: 1, pageSize: 10 }),
    queryFn: () => api.getRecommendations(window!.id, { page: 1, pageSize: 10 }),
    // Only a Captain may read recommendations; a Player gets 403.
    enabled: Boolean(window) && isCaptain,
  });

  const [refreshing, setRefreshing] = React.useState(false);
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
        window && isCaptain ? opponentsQuery.refetch() : Promise.resolve(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const go = {
    findOpponent: () =>
      window
        ? nav.navigate("RecommendedOpponents", { availabilityId: window.id, teamId: window.teamId, availability: window })
        : nav.navigate("LookingForMatchEditor", undefined),
    newWindow: () => nav.navigate("LookingForMatchEditor", undefined),
    pastWindows: () => nav.navigate("LookingForMatchList"),
    windowOpponents: (w: TeamAvailability) =>
      nav.navigate("RecommendedOpponents", { availabilityId: w.id, teamId: w.teamId, availability: w }),
    teamCard: (o: NonNullable<typeof opponentsQuery.data>["items"][number]) =>
      nav.navigate("TeamCard", { recommendation: o, availability: window }),
    challenge: (id: string) => nav.navigate("ChallengeDetail", { challengeId: id }),
    allChallenges: (tab: "received" | "sent") => nav.navigate("Challenges", { tab }),
    match: (id: string) => nav.navigate("MatchDetail", { matchId: id }),
    allMatches: () => nav.navigate("UpcomingMatches"),
  };

  return {
    now,
    team,
    isCaptain,
    hasTeam: teams.length > 0,
    teamsQuery,
    windowsQuery,
    open,
    past,
    window,
    setWindowId,
    counts,
    opponents: opponentsQuery.data?.items ?? [],
    opponentsTotal: opponentsQuery.data?.total,
    opponentsLoading: opponentsQuery.isPending && Boolean(window) && isCaptain,
    received: lists.received,
    sent: lists.sent,
    queue: queueQuery.data?.items,
    matches: nextScheduledMatches(matchesQuery.data?.items ?? [], 5),
    matchesQuery,
    myTeamIds: new Set(teams.map((t) => t.id)),
    refreshing,
    refresh,
    go,
  };
}

export type PlayData = ReturnType<typeof usePlayData>;
