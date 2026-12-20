import { Skeleton } from "@/components/ui/skeleton";
import { Entrance } from "@/components/stadium";
import type { PitchDetail } from "@footconnect/shared";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQueries, useQuery } from "@tanstack/react-query";
import * as React from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { MatchStrip, PitchCard, StepMeter, useBookingChallenge } from "../components/booking";
import { ScreenState } from "../components/screen";
import { api } from "../lib/api";
import { FORMAT_LABEL, gameOptionsForWindow, orderPitches, pitchDistance } from "../lib/booking-flow";
import { radiusWords } from "../lib/place-words";
import { queryKeys } from "../lib/query-keys";
import { useNow } from "../lib/use-now";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "ChoosePitch">;

const cardSkeleton = (
  <>
    <Skeleton className="h-44 w-full rounded-2xl" />
    <Skeleton className="h-44 w-full rounded-2xl" />
  </>
);

/**
 * Step 1 of 3: the match strip with "Book by" draining, the step meter, then the Pitches in the
 * agreed area as cards, those with a fitting Game Option first. Tapping a Pitch moves on, to the
 * Slot when only one Game Option fits. There is no docked button.
 */
export function ChoosePitchScreen({ route, navigation }: Props) {
  const { challengeId, challenge: initial } = route.params;
  const { query: challengeQuery, challenge, windowMinutes } = useBookingChallenge(challengeId, initial);
  const now = useNow();

  const params = challenge
    ? {
        format: challenge.format,
        lat: challenge.approximateArea.lat,
        lng: challenge.approximateArea.lng,
        radiusKm: challenge.radiusKm,
      }
    : undefined;
  const pitchesQuery = useQuery({
    queryKey: queryKeys.pitchesForChallenge(params),
    queryFn: () => api.getPitches(params!),
    enabled: !!params,
  });
  const pitches = pitchesQuery.data ?? [];

  // The Pitch list doesn't carry Game Options, so each listed Pitch's detail is loaded.
  const details = useQueries({
    queries: pitches.map((p) => ({
      queryKey: queryKeys.pitch(p.id),
      queryFn: () => api.getPitch(p.id),
    })),
  });
  const optionsByPitch = new Map(details.flatMap((d) => (d.data ? [[d.data.id, d.data.gameOptions] as const] : [])));
  const detailsLoading = details.some((d) => d.isLoading);
  // A Pitch whose details failed stays listed, disabled, so the others can still be chosen.
  const failedIds = new Set(pitches.filter((_, i) => details[i]?.isError).map((p) => p.id));
  const allDetailsFailed = pitches.length > 0 && failedIds.size === pitches.length;

  const refresh = () => {
    void challengeQuery.refetch();
    void pitchesQuery.refetch();
    details.forEach((d) => void d.refetch());
  };

  const choose = (pitch: PitchDetail | undefined, pitchId: string) => {
    if (!challenge) return;
    const fit = gameOptionsForWindow(pitch?.gameOptions ?? [], challenge.format, windowMinutes);
    const only = fit.skipStep ? fit.fitting[0] : undefined;
    if (only) navigation.navigate("ChooseSlot", { challengeId, pitchId, gameOptionId: only.id });
    else navigation.navigate("ChooseGameOption", { challengeId, pitchId });
  };

  let body: React.ReactNode;
  if (challengeQuery.isLoading || pitchesQuery.isLoading || detailsLoading) {
    body = <ScreenState state="loading" skeleton={cardSkeleton} />;
  } else if (challengeQuery.isError || pitchesQuery.isError || allDetailsFailed || !challenge) {
    body = <ScreenState state="error" onRetry={refresh} />;
  } else if (pitches.length === 0) {
    body = (
      <ScreenState
        state="empty"
        title="No Pitch in the agreed area"
        message={`No Pitch takes ${FORMAT_LABEL[challenge.format]} ${radiusWords(challenge.radiusKm).toLowerCase()} of the agreed area. Pull down to check again later.`}
      />
    );
  } else {
    const rows = orderPitches(pitches, optionsByPitch, challenge.format, windowMinutes).map((row) =>
      failedIds.has(row.pitch.id)
        ? { pitch: row.pitch, fromPriceMinor: undefined, disabledReason: "Couldn't load its Game Options. Pull down to try again." }
        : row,
    );
    body = (
      <View style={{ gap: 14 }}>
        {rows.map(({ pitch, fromPriceMinor, disabledReason }, i) => (
          <Entrance key={pitch.id} index={i}>
            <PitchCard
              pitch={pitch}
              distance={pitchDistance(challenge.approximateArea, pitch)}
              fromPriceMinor={fromPriceMinor}
              disabledReason={disabledReason}
              onPress={() => choose(details.find((d) => d.data?.id === pitch.id)?.data, pitch.id)}
            />
          </Entrance>
        ))}
      </View>
    );
  }

  return (
    <ScrollView
      className="bg-transparent flex-1"
      contentContainerStyle={{ gap: 16, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 }}
      refreshControl={<RefreshControl refreshing={pitchesQuery.isRefetching} onRefresh={refresh} />}
    >
      {challenge ? <MatchStrip challenge={challenge} now={now} bookBy /> : null}
      <StepMeter step={1} />
      {body}
    </ScrollView>
  );
}
