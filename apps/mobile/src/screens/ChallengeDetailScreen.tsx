import { ConfirmDialog, ScreenState, StatusBadge, TeamPair } from "@/components/screen";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import type { BookingDetailDto } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, RefreshControl, ScrollView, View } from "react-native";
import { AgreedArea, ChallengeBookingSection } from "../components/matchmaking";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { FORMAT_LABEL, presentBookingArea } from "../lib/booking-flow";
import {
  bookingViewerFor,
  bookStepFor,
  challengeHeading,
  challengeSide,
  challengeStatus,
  otherTeamName,
  whoBooks,
} from "../lib/challenge-words";
import { useIdempotencyKey } from "../lib/idempotency";
import { queryKeys } from "../lib/query-keys";
import { teamsCaptainedBy } from "../lib/team-summary";
import { reliabilityWords } from "../lib/team-words";
import { formatWhenRange } from "../lib/time-words";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "ChallengeDetail">;

type Command = "accept" | "decline" | "cancel";

const FAILED: Record<Command | "cancelBooking", string> = {
  accept: "Couldn't accept the challenge",
  decline: "Couldn't decline the challenge",
  cancel: "Couldn't cancel the challenge",
  cancelBooking: "Couldn't cancel the Booking",
};

/** The live Booking for a challenge, else the latest one, which says how the last attempt ended. */
function currentBooking(items: readonly BookingDetailDto[] | undefined): BookingDetailDto | undefined {
  return (
    items?.find((b) => b.status === "PENDING_OWNER_CONFIRMATION" || b.status === "CONFIRMED") ?? items?.[0]
  );
}

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

/**
 * The challenge page: who, its status in words, the two Teams, when and where, then the
 * commands. Once accepted it says who books and shows the Booking.
 */
export function ChallengeDetailScreen({ route, navigation }: Props) {
  const { challengeId } = route.params;
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = React.useState<"decline" | "cancel" | null>(null);
  const [refreshing, setRefreshing] = React.useState(false);
  const { idempotencyKey: acceptKey } = useIdempotencyKey();
  const { idempotencyKey: declineKey } = useIdempotencyKey();
  const { idempotencyKey: cancelKey } = useIdempotencyKey();
  const now = new Date();

  const challengeQuery = useQuery({
    queryKey: queryKeys.challenge(challengeId),
    queryFn: () => api.getChallenge(challengeId),
  });
  const challenge = challengeQuery.data;
  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const queueQuery = useQuery({ queryKey: queryKeys.actionQueue, queryFn: () => api.getViewerActionQueue() });
  const bookingsQuery = useQuery({
    queryKey: queryKeys.challengeBookings(challengeId),
    queryFn: () => api.getMyBookings({ page: 1, pageSize: 10, challengeId }),
    enabled: challenge?.status === "ACCEPTED",
    refetchInterval: 10000,
  });
  const challengerReliability = useQuery({
    queryKey: queryKeys.teamReliability(challenge?.challengerTeamId ?? ""),
    queryFn: () => api.getTeamReliability(challenge!.challengerTeamId),
    enabled: Boolean(challenge),
  });
  const opponentReliability = useQuery({
    queryKey: queryKeys.teamReliability(challenge?.opponentTeamId ?? ""),
    queryFn: () => api.getTeamReliability(challenge!.opponentTeamId),
    enabled: Boolean(challenge),
  });

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.challenge(challengeId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.challengeBookings(challengeId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.challengeInbox() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.challengeOutbox() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.actionQueue }),
      queryClient.invalidateQueries({ queryKey: queryKeys.myAvailability }),
      queryClient.invalidateQueries({ queryKey: queryKeys.allRecommendations }),
    ]);
  };

  const announce = (title: string, err: unknown) => {
    if (Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibilityWithOptions(`${title}. ${errorText(err)}`, { queue: true });
    }
  };

  const command = useMutation({
    mutationFn: async (which: Command) => {
      if (which === "accept") await api.acceptChallenge(challengeId, acceptKey);
      else if (which === "decline") await api.declineChallenge(challengeId, declineKey);
      else await api.cancelChallenge(challengeId, cancelKey);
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

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([challengeQuery.refetch(), queueQuery.refetch(), bookingsQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  if (challengeQuery.isPending || teamsQuery.isPending) return <ScreenState state="loading" />;
  if (challengeQuery.isError || !challenge) {
    return <ScreenState state="error" onRetry={() => void challengeQuery.refetch()} />;
  }

  const myTeamIds = new Set((teamsQuery.data ?? []).map((t) => t.id));
  const side = challengeSide(challenge, myTeamIds);
  const status = challengeStatus(challenge, side, now, bookStepFor(queueQuery.data?.items, challenge.id));
  const actions = challenge.availableActions;
  const accepted = challenge.status === "ACCEPTED";

  const captained = new Set(teamsCaptainedBy(teamsQuery.data ?? [], user?.id).map((t) => t.id));
  const viewer = bookingViewerFor(challenge, user?.id, captained);
  const booking = currentBooking(bookingsQuery.data?.items);
  const bookingView = presentBookingArea({ booking, viewer, bookingDeadline: challenge.bookingDeadline, now });

  const teamDetail = (elo: number, r: typeof challengerReliability.data) =>
    [`${Math.round(elo)} Elo`, r ? reliabilityWords(r).headline : undefined].filter(Boolean).join(" · ");
  const failed = command.isError ? FAILED[command.variables] : null;
  const other = otherTeamName(challenge, side);
  // Who books matters until a Booking is waiting for the Pitch Owner or confirmed.
  const bookingUnderway = bookingView.status === "waiting-for-owner" || bookingView.status === "confirmed";

  return (
    <ScrollView
      className="bg-transparent flex-1"
      contentContainerClassName="gap-5 px-4 pb-10 pt-4"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />
      }
    >
      <View className="gap-2">
        <Text accessibilityRole="header" className="font-sans-semibold text-foreground text-xl">
          {challengeHeading(challenge, side)}
        </Text>
        <View className="flex-row">
          <StatusBadge kind={status.kind} label={status.label} />
        </View>
        {status.line !== status.label ? <Text className="text-text-secondary text-base">{status.line}</Text> : null}
      </View>

      <View accessibilityLiveRegion="polite" collapsable={false}>
        {failed ? (
          <Alert variant="destructive" icon={CircleAlert}>
            <AlertTitle>{failed}</AlertTitle>
            <AlertDescription>{errorText(command.error)}</AlertDescription>
          </Alert>
        ) : null}
      </View>

      <TeamPair
        home={{
          name: challenge.challengerTeam.name,
          detail: teamDetail(challenge.challengerTeam.elo, challengerReliability.data),
        }}
        away={{
          name: challenge.opponentTeam.name,
          detail: teamDetail(challenge.opponentTeam.elo, opponentReliability.data),
        }}
      />

      <View className="gap-2">
        <Text className="font-sans-semibold text-foreground text-base tabular-nums">
          {formatWhenRange(challenge.startAt, challenge.endAt, now)}
        </Text>
        <Text className="text-muted-foreground text-sm">{FORMAT_LABEL[challenge.format]}</Text>
        <AgreedArea radiusKm={challenge.radiusKm} area={challenge.approximateArea} />
        {challenge.message ? <Text className="text-foreground text-base">“{challenge.message}”</Text> : null}
      </View>

      {actions.length > 0 ? (
        <View className="gap-3">
          {actions.includes("ACCEPT") ? (
            <Button
              className="h-auto min-h-12 w-full"
              disabled={command.isPending}
              onPress={() => command.mutate("accept")}
            >
              <Text>Accept</Text>
            </Button>
          ) : null}
          {actions.includes("DECLINE") ? (
            <Button
              variant="outline"
              className="h-auto min-h-11 w-full"
              disabled={command.isPending}
              onPress={() => setConfirm("decline")}
            >
              <Text>Decline</Text>
            </Button>
          ) : null}
          {actions.includes("CANCEL") ? (
            <Button
              variant="outline"
              className="h-auto min-h-11 w-full"
              disabled={command.isPending}
              onPress={() => setConfirm("cancel")}
            >
              <Text>Cancel challenge</Text>
            </Button>
          ) : null}
        </View>
      ) : null}

      {accepted && user ? (
        <View className="gap-3">
          {bookingUnderway ? null : <Text className="text-foreground text-base">{whoBooks(challenge, user.id, now)}</Text>}
          {bookingsQuery.isPending ? null : (
            <ChallengeBookingSection
              view={bookingView}
              booking={booking}
              bookingDeadline={challenge.bookingDeadline}
              now={now}
              cancelling={cancelBooking.isPending}
              cancelError={cancelBooking.isError ? `${FAILED.cancelBooking}. ${errorText(cancelBooking.error)}` : undefined}
              onBook={() => navigation.navigate("ChoosePitch", { challengeId: challenge.id, challenge })}
              onCancelBooking={() => booking && cancelBooking.mutate(booking.id)}
            />
          )}
        </View>
      ) : null}

      <ConfirmDialog
        open={confirm === "decline"}
        onOpenChange={(open) => setConfirm(open ? "decline" : null)}
        title={`Decline the challenge from ${other}?`}
        confirmLabel="Decline"
        onConfirm={() => command.mutate("decline")}
      />
      <ConfirmDialog
        open={confirm === "cancel"}
        onOpenChange={(open) => setConfirm(open ? "cancel" : null)}
        title={`Cancel the challenge to ${other}?`}
        description={`${other} can no longer accept it.`}
        confirmLabel="Cancel challenge"
        onConfirm={() => command.mutate("cancel")}
      />
    </ScrollView>
  );
}
