import { ApiProblem } from "@/components/auth";
import { ConfirmDialog, ScreenState } from "@/components/screen";
import { Button, Dock, Entrance, haptics } from "@/components/stadium";
import type { BookingDetailDto } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Check } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, RefreshControl, ScrollView, View } from "react-native";
import { AcceptedMoment, ChallengeBookingPanel, ChallengeFacts, VersusHero } from "../components/matchmaking";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { presentBookingArea } from "../lib/booking-flow";
import { challengeDock } from "../lib/challenge-board";
import {
  bookingViewerFor,
  bookStepFor,
  challengeSide,
  challengeStatus,
  otherTeamName,
  whoBooks,
} from "../lib/challenge-words";
import { useIdempotencyKey } from "../lib/idempotency";
import { noteWaitStarted } from "../lib/player-activity";
import { queryKeys } from "../lib/query-keys";
import { useNow } from "../lib/use-now";
import { teamsCaptainedBy } from "../lib/team-summary";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "ChallengeDetail">;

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

function announce(message: string) {
  if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
}

/**
 * The Challenge page, Versus: the status, both crests face to face with the kick-off between
 * them and the answer deadline draining, the Booking once accepted, and the facts. The page's
 * one lime button is docked above the tab bar: Accept while it waits for your answer, then Book
 * a Pitch or Book again when the Booking is yours to make. Decline and Cancel challenge are
 * outline buttons that ask first. Accepting gives the success haptic and a "Challenge accepted"
 * moment that says who books.
 */
export function ChallengeDetailScreen({ route, navigation }: Props) {
  const { challengeId } = route.params;
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const now = useNow();
  const [confirm, setConfirm] = React.useState<"decline" | "cancel" | null>(null);
  const [justAccepted, setJustAccepted] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const { idempotencyKey: acceptKey } = useIdempotencyKey();
  const { idempotencyKey: declineKey } = useIdempotencyKey();
  const { idempotencyKey: cancelKey } = useIdempotencyKey();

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

  const command = useMutation({
    mutationFn: async (which: Command) => {
      if (which === "accept") await api.acceptChallenge(challengeId, acceptKey);
      else if (which === "decline") await api.declineChallenge(challengeId, declineKey);
      else await api.cancelChallenge(challengeId, cancelKey);
    },
    onSuccess: (_data, which) => {
      if (which === "accept") {
        haptics.success();
        noteWaitStarted();
        setJustAccepted(true);
      }
    },
    onSettled: () => void refreshAll(),
    onError: (err, which) => announce(`${FAILED[which]}. ${errorText(err)}`),
  });

  const cancelBooking = useMutation({
    mutationFn: (bookingId: string) => api.cancelBooking(bookingId),
    onSettled: () => {
      void refreshAll();
      void queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
    },
    onError: (err) => announce(`${FAILED.cancelBooking}. ${errorText(err)}`),
  });

  // Says who books once the accepted challenge has come back with its booking deadline.
  const acceptedLine = justAccepted && challenge?.status === "ACCEPTED" && user ? whoBooks(challenge, user.id, now) : null;
  const announced = React.useRef(false);
  React.useEffect(() => {
    if (acceptedLine && !announced.current) {
      announced.current = true;
      announce(`Challenge accepted. ${acceptedLine}`);
    }
  }, [acceptedLine]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([challengeQuery.refetch(), queueQuery.refetch(), challenge?.status === "ACCEPTED" ? bookingsQuery.refetch() : undefined]);
    } finally {
      setRefreshing(false);
    }
  };

  if (challengeQuery.isPending || teamsQuery.isPending) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenState state="loading" />
      </View>
    );
  }
  if (challengeQuery.isError || !challenge) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenState state="error" onRetry={() => void challengeQuery.refetch()} />
      </View>
    );
  }

  const myTeamIds = new Set((teamsQuery.data ?? []).map((t) => t.id));
  const side = challengeSide(challenge, myTeamIds);
  const status = challengeStatus(challenge, side, now, bookStepFor(queueQuery.data?.items, challenge.id));
  const accepted = challenge.status === "ACCEPTED";

  const captained = new Set(teamsCaptainedBy(teamsQuery.data ?? [], user?.id).map((t) => t.id));
  const viewer = bookingViewerFor(challenge, user?.id, captained);
  const booking = currentBooking(bookingsQuery.data?.items);
  const bookingView = presentBookingArea({ booking, viewer, bookingDeadline: challenge.bookingDeadline, now });
  // Until the Bookings load, nothing to book is offered.
  const bookingActions = accepted && bookingsQuery.isSuccess ? bookingView.actions : { book: false, bookAgain: false };
  const dock = challengeDock({ availableActions: challenge.availableActions, booking: bookingActions });
  const other = otherTeamName(challenge, side);
  const failed = command.isError ? FAILED[command.variables] : undefined;
  const busy = command.isPending;
  const book = () => navigation.navigate("ChoosePitch", { challengeId: challenge.id, challenge });

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        className="bg-transparent flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 18 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />}
      >
        {acceptedLine ? <AcceptedMoment whoBooks={acceptedLine} /> : null}

        <Entrance index={0}>
          <VersusHero challenge={challenge} side={side} status={status} now={now} />
        </Entrance>

        <ApiProblem title={failed} message={failed ? errorText(command.error) : undefined} />

        {accepted && user && bookingsQuery.isSuccess ? (
          <Entrance index={1}>
            <ChallengeBookingPanel
              view={bookingView}
              booking={booking}
              bookingDeadline={challenge.bookingDeadline}
              acceptedAt={challenge.respondedAt ?? challenge.createdAt}
              now={now}
              cancelling={cancelBooking.isPending}
              cancelError={cancelBooking.isError ? `${FAILED.cancelBooking}. ${errorText(cancelBooking.error)}` : undefined}
              onCancelBooking={() => booking && cancelBooking.mutate(booking.id)}
            />
          </Entrance>
        ) : accepted && bookingsQuery.isError ? (
          <ScreenState state="error" onRetry={() => void bookingsQuery.refetch()} />
        ) : null}

        <Entrance index={2}>
          <ChallengeFacts challenge={challenge} now={now} />
        </Entrance>
      </ScrollView>

      <Dock>
        {dock.lime === "accept" ? (
          <Button variant="lime" label="Accept" icon={Check} haptic="none" busy={busy && command.variables === "accept"} disabled={busy} onPress={() => command.mutate("accept")} />
        ) : dock.lime ? (
          <Button variant="lime" label={dock.lime === "book-again" ? "Book again" : "Book a Pitch"} icon={CalendarCheck} onPress={book} />
        ) : null}
        {dock.outlines.length > 0 ? (
          <View style={{ flexDirection: "row", gap: 10 }}>
            {dock.outlines.includes("decline") ? (
              <Button variant="outline" label="Decline" disabled={busy} onPress={() => setConfirm("decline")} style={{ flex: 1 }} />
            ) : null}
            {dock.outlines.includes("cancel") ? (
              <Button variant="outline" label="Cancel challenge" disabled={busy} onPress={() => setConfirm("cancel")} style={{ flex: 1 }} />
            ) : null}
          </View>
        ) : null}
      </Dock>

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
        title={`Cancel the challenge ${side === "sent" ? "to" : "from"} ${other}?`}
        description={accepted ? `${other} sees that you cancelled it.` : `${other} can no longer accept it.`}
        confirmLabel="Cancel challenge"
        onConfirm={() => command.mutate("cancel")}
      />
    </View>
  );
}
