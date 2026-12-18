import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBookingChallenge } from "../components/booking";
import { ScreenState } from "../components/screen";
import { api } from "../lib/api";
import {
  bookingSentRoutes,
  FORMAT_LABEL,
  recoverFromBookingError,
  type BookingRecovery,
  type BookingRecoveryState,
} from "../lib/booking-flow";
import { useIdempotencyKey } from "../lib/idempotency";
import { formatDzd } from "../lib/money";
import { queryKeys } from "../lib/query-keys";
import { formatDuration, formatWhenRange } from "../lib/time-words";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "BookingReview">;

/** After a failed request, the one action that moves the Organizer on, by recovery. */
const NEXT_STEP: Record<Exclude<BookingRecovery, "retry">, string> = {
  "refresh-slots": "Choose another Slot",
  "reload-pitch": "Choose another Game Option",
  "back-to-pitches": "Choose another Pitch",
  "back-to-challenge": "Back to the challenge",
};

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <View
      className="gap-0.5 py-3"
      accessible
      accessibilityLabel={`${label}, ${value}`}
    >
      <Text className="text-text-secondary text-sm">{label}</Text>
      <Text className="font-sans-medium text-foreground text-base tabular-nums">
        {value}
      </Text>
    </View>
  );
}

/**
 * The review sheet: the Pitch, Slot, Game Option and Price as the API returned them, then
 * Send Booking request. After sending, the flow leaves the stack and the challenge page shows
 * the new state.
 */
export function BookingReviewScreen({ route, navigation }: Props) {
  const { challengeId, pitchId, gameOptionId, slotStartAt } = route.params;
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { idempotencyKey, resetKey } = useIdempotencyKey();
  const [failure, setFailure] = React.useState<
    BookingRecoveryState | undefined
  >(undefined);
  const now = new Date();

  const { query: challengeQuery, challenge } = useBookingChallenge(challengeId);
  const pitchQuery = useQuery({
    queryKey: queryKeys.pitch(pitchId),
    queryFn: () => api.getPitch(pitchId),
  });
  const slotParams = challenge
    ? { from: challenge.startAt, to: challenge.endAt, gameOptionId }
    : undefined;
  const slotsQuery = useQuery({
    queryKey: queryKeys.pitchSlots(pitchId, slotParams),
    queryFn: () => api.getAvailableSlots(pitchId, slotParams!),
    enabled: !!slotParams,
  });

  const pitch = pitchQuery.data;
  const option = pitch?.gameOptions.find((o) => o.id === gameOptionId);
  const slot = slotsQuery.data?.find((s) => s.startAt === slotStartAt);

  const leaveForChallenge = () => {
    const routes = bookingSentRoutes(navigation.getState().routes, challengeId);
    navigation.reset({ index: routes.length - 1, routes: routes as never });
  };

  const send = useMutation({
    mutationFn: () =>
      api.createBooking(
        { pitchId, challengeId, gameOptionId, startAt: slotStartAt },
        idempotencyKey,
      ),
    onSuccess: async () => {
      resetKey();
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.challenge(challengeId),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.challengeBookings(challengeId),
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.actionQueue }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myBookings }),
      ]);
      leaveForChallenge();
    },
    onError: (err) => {
      const state = recoverFromBookingError(err);
      // A retry is the same intent and keeps its key, so it can't make a second Booking.
      if (state.recovery !== "retry") resetKey();
      if (state.recovery === "refresh-slots")
        void queryClient.invalidateQueries({
          queryKey: queryKeys.pitchSlots(pitchId),
        });
      if (state.recovery === "reload-pitch")
        void queryClient.invalidateQueries({
          queryKey: queryKeys.pitch(pitchId),
        });
      if (state.recovery === "back-to-pitches")
        void queryClient.invalidateQueries({
          queryKey: ["pitches-for-challenge"],
        });
      if (state.recovery === "back-to-challenge")
        void queryClient.invalidateQueries({
          queryKey: queryKeys.challenge(challengeId),
        });
      setFailure(state);
      if (Platform.OS === "ios")
        AccessibilityInfo.announceForAccessibilityWithOptions(state.message, {
          queue: true,
        });
    },
  });

  const moveOn = (recovery: Exclude<BookingRecovery, "retry">) => {
    if (recovery === "refresh-slots")
      navigation.popTo("ChooseSlot", { challengeId, pitchId, gameOptionId });
    else if (recovery === "reload-pitch")
      navigation.popTo("ChooseGameOption", { challengeId, pitchId });
    else if (recovery === "back-to-pitches")
      navigation.popTo("ChoosePitch", { challengeId });
    else leaveForChallenge();
  };

  if (
    challengeQuery.isLoading ||
    pitchQuery.isLoading ||
    slotsQuery.isLoading
  ) {
    return (
      <View className="bg-background px-4 py-6">
        <ScreenState state="loading" />
      </View>
    );
  }
  if (!challenge || !pitch || !option || !slot) {
    return (
      <View className="bg-background px-4 py-6">
        {challengeQuery.isError || pitchQuery.isError || slotsQuery.isError ? (
          <ScreenState
            state="error"
            onRetry={() => {
              void challengeQuery.refetch();
              void pitchQuery.refetch();
              void slotsQuery.refetch();
            }}
          />
        ) : (
          <ScreenState
            state="empty"
            title="That Slot is no longer open"
            message="Someone took it, or the Pitch changed it."
            action={{
              label: "Choose another Slot",
              onPress: () => moveOn("refresh-slots"),
            }}
          />
        )}
      </View>
    );
  }

  const failed = failure && !send.isPending ? failure : undefined;
  const nextStep =
    failed && failed.recovery !== "retry" ? failed.recovery : undefined;

  return (
    <ScrollView
      className="bg-background"
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) }}
    >
      <View className="gap-4 px-4 pt-6">
        <Text
          accessibilityRole="header"
          className="font-sans-semibold text-foreground text-xl"
        >
          Review your Booking
        </Text>

        {failed ? (
          <View accessibilityLiveRegion="polite" collapsable={false}>
            <Alert variant="destructive" icon={CircleAlert}>
              <AlertTitle>Couldn't send the Booking request</AlertTitle>
              <AlertDescription>{failed.message}</AlertDescription>
            </Alert>
          </View>
        ) : null}

        <View>
          <ReviewRow label="Pitch" value={`${pitch.name} · ${pitch.address}`} />
          <Separator />
          <ReviewRow
            label="Slot"
            value={formatWhenRange(slot.startAt, slot.endAt, now)}
          />
          <Separator />
          <ReviewRow
            label="Game Option"
            value={`${FORMAT_LABEL[option.format]} · ${formatDuration(option.durationMinutes)}`}
          />
          <Separator />
          <ReviewRow label="Price" value={formatDzd(slot.price.amountMinor)} />
        </View>

        <Text className="text-text-secondary text-sm">
          You pay at the Pitch. The Pitch Owner confirms or declines, and you
          get a notification.
        </Text>

        <View className="gap-2 pt-2">
          {nextStep ? (
            <Button
              className="h-auto min-h-12 w-full"
              onPress={() => moveOn(nextStep)}
            >
              <Text>{NEXT_STEP[nextStep]}</Text>
            </Button>
          ) : (
            <Button
              className="h-auto min-h-12 w-full"
              disabled={send.isPending}
              onPress={() => send.mutate()}
            >
              <Text>
                {send.isPending ? "Sending…" : "Send Booking request"}
              </Text>
            </Button>
          )}
          <Button
            variant="ghost"
            className="h-auto min-h-12 w-full"
            disabled={send.isPending}
            onPress={() => navigation.goBack()}
          >
            <Text>Not now</Text>
          </Button>
        </View>
      </View>
    </ScrollView>
  );
}
