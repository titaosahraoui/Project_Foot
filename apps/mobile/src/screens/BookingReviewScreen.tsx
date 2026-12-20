import { ApiProblem } from "@/components/auth";
import { ScreenState } from "@/components/screen";
import { Button, Crest, Entrance, Eyebrow, haptics, raisedSurface } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, CircleCheck, MapPin, Timer } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBookingChallenge, useBookingPitch, useBookingSlots } from "../components/booking";
import { api } from "../lib/api";
import {
  bookingSentRoutes,
  bookingWayOut,
  gameOptionWords,
  PAYMENT_LABEL,
  recoverFromBookingError,
  recoveryInStack,
  type BookingRecovery,
  type BookingRecoveryState,
} from "../lib/booking-flow";
import { useIdempotencyKey } from "../lib/idempotency";
import { formatDzd } from "../lib/money";
import { queryKeys } from "../lib/query-keys";
import { formatClock, formatDay, formatWhenRange } from "../lib/time-words";
import { FONT } from "../theme/font-names";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "BookingReview">;

/** How long "Request sent" shows before the Challenge page takes over. */
const SENT_MOMENT_MS = 1400;

function ReviewRow({ icon, label, value }: { icon: React.ComponentProps<typeof Icon>["as"]; label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", paddingVertical: 10 }}>
      <View
        style={{ width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceTile }}
      >
        <Icon as={icon} aria-hidden color={colors.textPrimary} size={18} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Eyebrow>{label}</Eyebrow>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, lineHeight: 20, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
          {value}
        </Text>
      </View>
    </View>
  );
}

/**
 * The Booking review sheet, a native form sheet: both crests with the Slot's kick-off between
 * them, the Price big with "Pay at the Pitch", then the Pitch and the Game Option. The lime
 * Send Booking request gives the success haptic and a "Request sent" moment, then the flow
 * leaves the stack and the Challenge page shows the new state. On a failure, a red panel says
 * why and the lime button becomes the way out.
 */
export function BookingReviewScreen({ route, navigation }: Props) {
  const { challengeId, pitchId, gameOptionId, slotStartAt } = route.params;
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { idempotencyKey, resetKey } = useIdempotencyKey();
  const [failure, setFailure] = React.useState<BookingRecoveryState | undefined>(undefined);
  const [sent, setSent] = React.useState(false);
  const now = new Date();

  const { query: challengeQuery, challenge } = useBookingChallenge(challengeId);
  const pitchQuery = useBookingPitch(pitchId);
  const slotsQuery = useBookingSlots(pitchId, gameOptionId, challenge);

  const pitch = pitchQuery.data;
  const option = pitch?.gameOptions.find((o) => o.id === gameOptionId);
  const slot = slotsQuery.data?.find((s) => s.startAt === slotStartAt);

  const leaveForChallenge = React.useCallback(() => {
    const routes = bookingSentRoutes(navigation.getState().routes, challengeId);
    navigation.reset({ index: routes.length - 1, routes: routes as never });
  }, [navigation, challengeId]);

  // After "Request sent" has shown, the Challenge page takes over. Until then the sheet can't be
  // swiped away, or the move to the Challenge page would be lost with it.
  React.useEffect(() => {
    if (!sent) return;
    navigation.setOptions({ gestureEnabled: false });
    const timer = setTimeout(leaveForChallenge, SENT_MOMENT_MS);
    return () => clearTimeout(timer);
  }, [sent, leaveForChallenge, navigation]);

  const send = useMutation({
    mutationFn: () => api.createBooking({ pitchId, challengeId, gameOptionId, startAt: slotStartAt }, idempotencyKey),
    onSuccess: async () => {
      resetKey();
      haptics.success();
      setSent(true);
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions("Request sent", { queue: true });
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.challenge(challengeId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.challengeBookings(challengeId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.actionQueue }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myBookings }),
      ]);
    },
    onError: (err) => {
      const state = recoverFromBookingError(err);
      // A retry is the same intent and keeps its key, so it can't make a second Booking.
      if (state.recovery !== "retry") resetKey();
      if (state.recovery === "refresh-slots") void queryClient.invalidateQueries({ queryKey: queryKeys.pitchSlots(pitchId) });
      if (state.recovery === "reload-pitch") void queryClient.invalidateQueries({ queryKey: queryKeys.pitch(pitchId) });
      if (state.recovery === "back-to-pitches") void queryClient.invalidateQueries({ queryKey: queryKeys.pitchesForChallenge() });
      if (state.recovery === "back-to-challenge") void queryClient.invalidateQueries({ queryKey: queryKeys.challenge(challengeId) });
      // "Choose another Game Option" needs step 2 below the sheet; a skipped step goes back to the Pitches.
      setFailure({ ...state, recovery: recoveryInStack(state.recovery, navigation.getState().routes.map((r) => r.name)) });
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions(`Couldn't send the Booking request. ${state.message}`, { queue: true });
      }
    },
  });

  const moveOn = (recovery: BookingRecovery) => {
    if (recovery === "retry") send.mutate();
    else if (recovery === "refresh-slots") navigation.popTo("ChooseSlot", { challengeId, pitchId, gameOptionId });
    else if (recovery === "reload-pitch") navigation.popTo("ChooseGameOption", { challengeId, pitchId });
    else if (recovery === "back-to-pitches") navigation.popTo("ChoosePitch", { challengeId });
    else leaveForChallenge();
  };

  const sheet = (children: React.ReactNode) => (
    <ScrollView
      className="bg-background"
      contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 18 }}
    >
      {children}
    </ScrollView>
  );

  if (sent) {
    return sheet(
      <Entrance>
        <View accessible accessibilityLabel="Request sent. The Pitch Owner confirms or declines, and you get a notification." style={{ alignItems: "center", gap: 10, paddingVertical: 24 }}>
          <Icon as={CircleCheck} aria-hidden color={colors.win} size={56} />
          <Text style={{ fontFamily: FONT.heading, fontSize: 32, textTransform: "uppercase", color: colors.textPrimary }}>Request sent</Text>
          <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary, textAlign: "center" }}>
            The Pitch Owner confirms or declines, and you get a notification.
          </Text>
        </View>
      </Entrance>,
    );
  }

  if (challengeQuery.isLoading || pitchQuery.isLoading || slotsQuery.isLoading) {
    return sheet(<ScreenState state="loading" />);
  }
  if (!challenge || !pitch || !option || !slot) {
    return sheet(
      challengeQuery.isError || pitchQuery.isError || slotsQuery.isError ? (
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
          action={{ label: "Choose another Slot", onPress: () => moveOn("refresh-slots") }}
        />
      ),
    );
  }

  const failed = failure && !send.isPending ? failure : undefined;
  const { challengerTeam: home, opponentTeam: away } = challenge;
  const kickOff = formatClock(slot.startAt);
  const price = formatDzd(slot.price.amountMinor);

  return sheet(
    <>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 28, textTransform: "uppercase", color: colors.textPrimary }}>
        Review Booking
      </Text>

      <View
        accessible
        accessibilityLabel={`${home.name} versus ${away.name}, ${formatWhenRange(slot.startAt, slot.endAt, now)}`}
        style={[raisedSurface, { padding: 16, flexDirection: "row", alignItems: "center", gap: 12 }]}
      >
        <Crest teamId={home.id} name={home.name} size={44} />
        <View style={{ flex: 1, alignItems: "center" }}>
          <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textSecondary }}>{formatDay(slot.startAt, now)}</Text>
          <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 40, lineHeight: 42, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
            {kickOff}
          </Text>
          <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
            {`until ${formatClock(slot.endAt)}`}
          </Text>
        </View>
        <Crest teamId={away.id} name={away.name} size={44} />
      </View>

      <View accessible accessibilityLabel={`Price, ${price}. ${PAYMENT_LABEL.UNPAID}`} style={{ alignItems: "center", gap: 2 }}>
        <Eyebrow>Price</Eyebrow>
        <Text style={{ fontFamily: FONT.heading, fontSize: 44, lineHeight: 46, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{price}</Text>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textSecondary }}>{PAYMENT_LABEL.UNPAID}</Text>
      </View>

      <View>
        <ReviewRow icon={MapPin} label="Pitch" value={`${pitch.name} · ${pitch.address}`} />
        <ReviewRow icon={Timer} label="Game Option" value={gameOptionWords(option, { price: false })} />
      </View>

      <ApiProblem title={failed ? "Couldn't send the Booking request" : undefined} message={failed?.message} />

      <View style={{ gap: 8 }}>
        {failed ? (
          <Button variant="lime" label={bookingWayOut(failed.recovery)} haptic={failed.recovery === "retry" ? "none" : "tap"} onPress={() => moveOn(failed.recovery)} />
        ) : (
          <Button
            variant="lime"
            label="Send Booking request"
            icon={CalendarCheck}
            haptic="none"
            busy={send.isPending}
            onPress={() => send.mutate()}
          />
        )}
        <Button variant="outline" label="Not now" disabled={send.isPending} onPress={() => navigation.goBack()} />
      </View>
    </>,
  );
}
