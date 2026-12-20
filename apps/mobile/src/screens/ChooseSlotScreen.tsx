import { Button, Dock, Eyebrow } from "@/components/stadium";
import type { AvailableSlot } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { CalendarCheck } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, RefreshControl, ScrollView, Text, View } from "react-native";
import { MatchStrip, SlotTile, StepMeter, useBookingChallenge, useBookingPitch, useBookingSlots } from "../components/booking";
import { ScreenState } from "../components/screen";
import { bookingDock, gameOptionWords, groupSlotsByAlgiersDay } from "../lib/booking-flow";
import { useNow } from "../lib/use-now";
import { FONT } from "../theme/font-names";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "ChooseSlot">;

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

/**
 * Step 3 of 3: the open Slots in the agreed window as big time tiles, grouped by Algiers day.
 * The docked button says "Choose a Slot" in grey until one is chosen, then is the lime
 * "Review Booking · 19:00", which opens the review sheet.
 */
export function ChooseSlotScreen({ route, navigation }: Props) {
  const { challengeId, pitchId, gameOptionId } = route.params;
  const now = useNow();
  const { query: challengeQuery, challenge } = useBookingChallenge(challengeId);
  const pitchQuery = useBookingPitch(pitchId);
  const slotsQuery = useBookingSlots(pitchId, gameOptionId, challenge);
  const [chosen, setChosen] = React.useState<AvailableSlot | undefined>(undefined);

  const pitch = pitchQuery.data;
  const option = pitch?.gameOptions.find((o) => o.id === gameOptionId);
  const days = challenge && slotsQuery.data ? groupSlotsByAlgiersDay(slotsQuery.data, challenge, now) : [];
  const selected = days.some((d) => d.slots.some((s) => s.startAt === chosen?.startAt)) ? chosen : undefined;
  const dock = bookingDock({ step: 3, slotStartAt: selected?.startAt });

  const refresh = () => {
    void challengeQuery.refetch();
    void pitchQuery.refetch();
    void slotsQuery.refetch();
  };

  let body: React.ReactNode;
  if (challengeQuery.isLoading || pitchQuery.isLoading || slotsQuery.isLoading) {
    body = <ScreenState state="loading" />;
  } else if (challengeQuery.isError || pitchQuery.isError || slotsQuery.isError || !challenge) {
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
      <View key={day.dateStr} accessibilityRole="radiogroup" accessibilityLabel={day.label} style={{ gap: 10 }}>
        <View accessibilityRole="header">
          <Eyebrow>{day.label}</Eyebrow>
        </View>
        {inRows(day.slots).map((row, i) => (
          <View key={i} style={{ flexDirection: "row", gap: 10 }}>
            {row.map((slot, j) =>
              slot ? (
                <SlotTile key={slot.startAt} slot={slot} now={now} chosen={slot.startAt === selected?.startAt} onPress={() => setChosen(slot)} />
              ) : (
                <View key={`gap-${j}`} style={{ flex: 1 }} />
              ),
            )}
          </View>
        ))}
      </View>
    ));
  }

  const go = () => {
    if (selected) {
      navigation.navigate("BookingReview", { challengeId, pitchId, gameOptionId, slotStartAt: selected.startAt });
    } else if (Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibilityWithOptions(dock.label, { queue: true });
    }
  };

  return (
    <View className="bg-transparent flex-1">
      <ScrollView
        contentContainerStyle={{ gap: 18, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={slotsQuery.isRefetching} onRefresh={refresh} />}
      >
        {challenge ? <MatchStrip challenge={challenge} now={now} /> : null}
        <StepMeter step={3} />
        {pitch ? (
          <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
            {[pitch.name, option ? gameOptionWords(option) : undefined].filter(Boolean).join(" · ")}
          </Text>
        ) : null}
        {body}
      </ScrollView>
      {challenge && slotsQuery.isSuccess && days.length > 0 ? (
        <Dock>
          <Button variant={dock.variant} label={dock.label} icon={selected ? CalendarCheck : undefined} onPress={go} />
        </Dock>
      ) : null}
    </View>
  );
}
