import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import type { AvailableSlot } from "@footconnect/shared";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  gameOptionWords,
  SlotChip,
  StepHeader,
  useBookingChallenge,
} from "../components/booking";
import { ScreenState } from "../components/screen";
import { api } from "../lib/api";
import { groupSlotsByAlgiersDay } from "../lib/booking-flow";
import { formatAlgiersTime } from "../lib/format-pitch";
import { queryKeys } from "../lib/query-keys";
import { formatWhenRange } from "../lib/time-words";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "ChooseSlot">;

const COLUMNS = 3;

function inRows<T>(items: readonly T[]): (T | undefined)[][] {
  const rows: (T | undefined)[][] = [];
  for (let i = 0; i < items.length; i += COLUMNS) {
    const row: (T | undefined)[] = items.slice(i, i + COLUMNS);
    while (row.length < COLUMNS) row.push(undefined);
    rows.push(row);
  }
  return rows;
}

/** Step 3 of 3: the open Slots in the agreed window, by Algiers day. */
export function ChooseSlotScreen({ route, navigation }: Props) {
  const { challengeId, pitchId, gameOptionId } = route.params;
  const insets = useSafeAreaInsets();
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
  const [chosen, setChosen] = React.useState<AvailableSlot | undefined>(
    undefined,
  );

  const pitch = pitchQuery.data;
  const option = pitch?.gameOptions.find((o) => o.id === gameOptionId);
  const days =
    challenge && slotsQuery.data
      ? groupSlotsByAlgiersDay(slotsQuery.data, challenge, now)
      : [];
  const selected = days.some((d) =>
    d.slots.some((s) => s.startAt === chosen?.startAt),
  )
    ? chosen
    : undefined;

  const refresh = () => {
    void challengeQuery.refetch();
    void pitchQuery.refetch();
    void slotsQuery.refetch();
  };

  let body: React.ReactNode;
  if (
    challengeQuery.isLoading ||
    pitchQuery.isLoading ||
    slotsQuery.isLoading
  ) {
    body = <ScreenState state="loading" />;
  } else if (
    challengeQuery.isError ||
    pitchQuery.isError ||
    slotsQuery.isError ||
    !challenge
  ) {
    body = <ScreenState state="error" onRetry={refresh} />;
  } else if (days.length === 0) {
    body = (
      <ScreenState
        state="empty"
        title="No Slot in your window"
        message="This Pitch has no open Slot in the agreed window. Go back and choose another Game Option or Pitch."
      />
    );
  } else {
    body = days.map((day) => (
      <View key={day.dateStr} className="gap-2">
        <Text
          accessibilityRole="header"
          className="font-sans-semibold text-foreground text-base"
        >
          {day.label}
        </Text>
        {inRows(day.slots).map((row, i) => (
          <View key={i} className="flex-row gap-2">
            {row.map((slot, j) =>
              slot ? (
                <SlotChip
                  key={slot.startAt}
                  time={formatAlgiersTime(slot.startAt)}
                  label={formatWhenRange(slot.startAt, slot.endAt, now)}
                  selected={slot.startAt === selected?.startAt}
                  onPress={() => setChosen(slot)}
                />
              ) : (
                <View key={`gap-${j}`} className="flex-1" />
              ),
            )}
          </View>
        ))}
      </View>
    ));
  }

  return (
    <View className="bg-background flex-1">
      <ScrollView
        contentContainerClassName="gap-5 px-4 pb-6 pt-4"
        refreshControl={
          <RefreshControl
            refreshing={slotsQuery.isRefetching}
            onRefresh={refresh}
          />
        }
      >
        <StepHeader step={3} />
        <View className="gap-1">
          <Text
            accessibilityRole="header"
            className="font-sans-semibold text-foreground text-xl"
          >
            Choose a Slot
          </Text>
          {pitch ? (
            <Text className="text-text-secondary text-sm tabular-nums">
              {[pitch.name, option ? gameOptionWords(option) : undefined]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          ) : null}
        </View>
        {body}
      </ScrollView>
      <View
        className="border-border border-t px-4 pt-3"
        style={{ paddingBottom: Math.max(insets.bottom, 12) }}
      >
        <Button
          className="h-auto min-h-12 w-full"
          disabled={!selected}
          onPress={() =>
            selected &&
            navigation.navigate("BookingReview", {
              challengeId,
              pitchId,
              gameOptionId,
              slotStartAt: selected.startAt,
            })
          }
        >
          <Text>Review Booking</Text>
        </Button>
      </View>
    </View>
  );
}
