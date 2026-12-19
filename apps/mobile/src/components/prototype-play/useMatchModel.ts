/** PROTOTYPE: the Match page's data and commands, lifted from Spec 15's MatchDetailScreen. */
import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AccessibilityInfo, Linking, Platform } from "react-native";
import { useMatch, useMatchResult } from "../match";
import { api } from "../../lib/api";
import { useIdempotencyKey } from "../../lib/idempotency";
import { matchTimeline, presentMatchPage, viewerSideOf } from "../../lib/match-page";
import { mapsUrl } from "../../lib/place-words";
import { queryKeys } from "../../lib/query-keys";
import { errorText } from "./kit";

export function useMatchModel(matchId: string) {
  const nav = useNavigation<any>();
  const queryClient = useQueryClient();
  const [lineupOpen, setLineupOpen] = React.useState(false);
  const [confirmCancel, setConfirmCancel] = React.useState(false);
  const { idempotencyKey: cancelKey } = useIdempotencyKey();

  const matchQuery = useMatch(matchId);
  const match = matchQuery.data;
  const resultQuery = useMatchResult(matchId, Boolean(match));
  const lineupsQuery = useQuery({ queryKey: queryKeys.matchLineups(matchId), queryFn: () => api.getMatchLineups(matchId) });
  const bookingQuery = useQuery({
    queryKey: queryKeys.booking(match?.bookingId ?? ""),
    queryFn: () => api.getBooking(match!.bookingId),
    enabled: Boolean(match),
    retry: false,
  });
  const side = match ? viewerSideOf(match.viewerActions.role) : null;
  const viewerTeamId = side === "home" ? match?.homeTeamId : side === "away" ? match?.awayTeamId : undefined;
  const historyQuery = useQuery({
    queryKey: queryKeys.teamRatingHistory(viewerTeamId ?? "", { pageSize: 50 }),
    queryFn: () => api.getTeamRatingHistory(viewerTeamId!, { page: 1, pageSize: 50 }),
    enabled: match?.status === "VERIFIED" && Boolean(viewerTeamId),
  });

  const cancelBooking = useMutation({
    mutationFn: () => api.cancelBooking(match!.bookingId, undefined, cancelKey),
    onSettled: () => {
      for (const queryKey of [queryKeys.match(matchId), queryKeys.booking(match!.bookingId), queryKeys.myMatches(), queryKeys.actionQueue]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
    onError: (err) => {
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(`Couldn't cancel the Booking. ${errorText(err)}`, { queue: true });
    },
  });

  const [refreshing, setRefreshing] = React.useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([matchQuery.refetch(), resultQuery.refetch(), lineupsQuery.refetch(), bookingQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  if (!match) return { ready: false as const, matchQuery };

  const now = new Date();
  const booking = bookingQuery.data ?? null;
  const result = resultQuery.data ?? null;
  const ratingEntry = historyQuery.data?.items.find((e) => e.matchId === match.id) ?? null;
  const view = presentMatchPage({ match, result, viewerSide: side, ratingEntry, booking, now });
  const steps = matchTimeline({ match, booking, result, now });
  const viewerIsCaptain = side !== null && match.viewerActions.role.endsWith("_CAPTAIN");
  const primary = view.primary;
  const showPrimary = Boolean(primary && (primary.action !== "challenge" || booking?.challengeId));
  const final = result?.result ?? null;

  const runPrimary = () => {
    if (!primary) return;
    if (primary.action === "lineup") setLineupOpen(true);
    else if (primary.action === "score") nav.navigate("SubmitScore", { matchId });
    else if (primary.action === "dispute") nav.navigate("DisputeScore", { matchId });
    else if (booking) nav.navigate("ChallengeDetail", { challengeId: booking.challengeId });
  };
  const directions = () => {
    const platform = Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web";
    void Linking.openURL(
      mapsUrl({ label: match.pitch.name, lat: match.pitch.latitude, lng: match.pitch.longitude, address: match.pitch.address }, platform),
    );
  };

  return {
    ready: true as const,
    match,
    side,
    view,
    steps,
    final,
    ratingEntry,
    ratingLoading: historyQuery.isPending && match.status === "VERIFIED" && Boolean(viewerTeamId),
    lineups: lineupsQuery.data,
    lineupsError: lineupsQuery.isError,
    retryLineups: () => void lineupsQuery.refetch(),
    booking,
    viewerIsCaptain,
    captainTeamId: side === "home" ? match.homeTeamId : match.awayTeamId,
    captainTeamName: side === "home" ? match.homeTeam.name : match.awayTeam.name,
    captainSnapshot: (side === "home" ? lineupsQuery.data?.homeTeam.current : lineupsQuery.data?.awayTeam.current) ?? null,
    primary: showPrimary ? primary : undefined,
    runPrimary,
    directions,
    lineupOpen,
    setLineupOpen,
    confirmCancel,
    setConfirmCancel,
    cancelBooking,
    refreshing,
    refresh,
  };
}

export type MatchModel = Extract<ReturnType<typeof useMatchModel>, { ready: true }>;
