/** PROTOTYPE: the Challenge page's data and commands, lifted from Spec 15's ChallengeDetailScreen. */
import type { BookingDetailDto } from "@footconnect/shared";
import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AccessibilityInfo, Platform } from "react-native";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth-context";
import { presentBookingArea } from "../../lib/booking-flow";
import { bookingSectionWords, bookingViewerFor, bookStepFor, challengeSide, challengeStatus, whoBooks } from "../../lib/challenge-words";
import { useIdempotencyKey } from "../../lib/idempotency";
import { queryKeys } from "../../lib/query-keys";
import { teamsCaptainedBy } from "../../lib/team-summary";
import { success } from "./haptics";
import { errorText } from "./kit";

type Command = "accept" | "decline" | "cancel";
export const FAILED: Record<Command | "cancelBooking", string> = {
  accept: "Couldn't accept the challenge",
  decline: "Couldn't decline the challenge",
  cancel: "Couldn't cancel the challenge",
  cancelBooking: "Couldn't cancel the Booking",
};

function currentBooking(items: readonly BookingDetailDto[] | undefined) {
  return items?.find((b) => b.status === "PENDING_OWNER_CONFIRMATION" || b.status === "CONFIRMED") ?? items?.[0];
}

export function useChallengeModel(challengeId: string) {
  const { user } = useAuth();
  const nav = useNavigation<any>();
  const queryClient = useQueryClient();
  const { idempotencyKey: acceptKey } = useIdempotencyKey();
  const { idempotencyKey: declineKey } = useIdempotencyKey();
  const { idempotencyKey: cancelKey } = useIdempotencyKey();
  const [justAccepted, setJustAccepted] = React.useState(false);

  const challengeQuery = useQuery({ queryKey: queryKeys.challenge(challengeId), queryFn: () => api.getChallenge(challengeId) });
  const challenge = challengeQuery.data;
  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const queueQuery = useQuery({ queryKey: queryKeys.actionQueue, queryFn: () => api.getViewerActionQueue() });
  const bookingsQuery = useQuery({
    queryKey: queryKeys.challengeBookings(challengeId),
    queryFn: () => api.getMyBookings({ page: 1, pageSize: 10, challengeId }),
    enabled: challenge?.status === "ACCEPTED",
    refetchInterval: 10000,
  });

  const refreshAll = async () => {
    await Promise.all(
      [
        queryKeys.challenge(challengeId),
        queryKeys.challengeBookings(challengeId),
        queryKeys.challengeInbox(),
        queryKeys.challengeOutbox(),
        queryKeys.actionQueue,
        queryKeys.myAvailability,
        queryKeys.allRecommendations,
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
  };
  const announce = (title: string, err: unknown) => {
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(`${title}. ${errorText(err)}`, { queue: true });
  };

  const command = useMutation({
    mutationFn: async (which: Command) => {
      if (which === "accept") await api.acceptChallenge(challengeId, acceptKey);
      else if (which === "decline") await api.declineChallenge(challengeId, declineKey);
      else await api.cancelChallenge(challengeId, cancelKey);
    },
    onSuccess: (_d, which) => {
      if (which === "accept") {
        success();
        setJustAccepted(true);
        if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions("Challenge accepted", { queue: true });
      }
    },
    onSettled: () => void refreshAll(),
    onError: (err, which) => announce(FAILED[which], err),
  });
  const cancelBooking = useMutation({
    mutationFn: (bookingId: string) => api.cancelBooking(bookingId),
    onSettled: () => {
      void refreshAll();
      void queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
    },
    onError: (err) => announce(FAILED.cancelBooking, err),
  });

  const [refreshing, setRefreshing] = React.useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([challengeQuery.refetch(), queueQuery.refetch(), bookingsQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  const now = new Date();
  if (!challenge || !teamsQuery.data) {
    return { ready: false as const, challengeQuery, teamsQuery };
  }
  const myTeamIds = new Set(teamsQuery.data.map((t) => t.id));
  const side = challengeSide(challenge, myTeamIds);
  const book = bookStepFor(queueQuery.data?.items, challenge.id);
  const status = challengeStatus(challenge, side, now, book);
  const captained = new Set(teamsCaptainedBy(teamsQuery.data, user?.id).map((t) => t.id));
  const viewer = bookingViewerFor(challenge, user?.id, captained);
  const booking = currentBooking(bookingsQuery.data?.items);
  const bookingView = presentBookingArea({ booking, viewer, bookingDeadline: challenge.bookingDeadline, now });
  const bookingWords = bookingSectionWords(bookingView, { booking, bookingDeadline: challenge.bookingDeadline, now });
  const bookingUnderway = bookingView.status === "waiting-for-owner" || bookingView.status === "confirmed";
  const mine = side === "received" ? challenge.opponentTeam : challenge.challengerTeam;
  const theirs = side === "received" ? challenge.challengerTeam : challenge.opponentTeam;

  return {
    ready: true as const,
    challenge,
    side,
    status,
    book,
    mine,
    theirs,
    actions: challenge.availableActions,
    accepted: challenge.status === "ACCEPTED",
    booking,
    bookingView,
    bookingWords,
    bookingUnderway,
    bookingLoading: bookingsQuery.isPending,
    whoBooks: user ? whoBooks(challenge, user.id, now) : "",
    command,
    cancelBooking,
    justAccepted,
    refreshing,
    refresh,
    failed: command.isError ? FAILED[command.variables] : null,
    go: {
      book: () => nav.navigate("ChoosePitch", { challengeId: challenge.id, challenge }),
      team: (teamId: string) => nav.navigate("TeamDetail", { teamId }),
    },
  };
}

export type ChallengeModel = Extract<ReturnType<typeof useChallengeModel>, { ready: true }>;
