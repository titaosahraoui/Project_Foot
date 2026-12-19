import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import type { PitchDetail } from "@footconnect/shared";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQueries, useQuery } from "@tanstack/react-query";
import * as React from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { PitchChoiceCard, StepHeader, useBookingChallenge } from "../components/booking";
import { ScreenState } from "../components/screen";
import { api } from "../lib/api";
import { FORMAT_LABEL, gameOptionsForWindow, orderPitches } from "../lib/booking-flow";
import { calculateDistanceKm } from "../lib/geo";
import { distanceWords, radiusWords } from "../lib/place-words";
import { queryKeys } from "../lib/query-keys";
import { formatWhenRange } from "../lib/time-words";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "ChoosePitch">;

const cardSkeleton = (
  <>
    <Skeleton className="h-56 w-full rounded-xl" />
    <Skeleton className="h-56 w-full rounded-xl" />
  </>
);

/** Step 1 of 3: the Pitches in the agreed area, those that fit the window first. */
export function ChoosePitchScreen({ route, navigation }: Props) {
  const { challengeId, challenge: initial } = route.params;
  const {
    query: challengeQuery,
    challenge,
    windowMinutes,
  } = useBookingChallenge(challengeId, initial);
  const now = new Date();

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
  const optionsByPitch = new Map(
    details.flatMap((d) => (d.data ? [[d.data.id, d.data.gameOptions] as const] : [])),
  );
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
    if (only)
      navigation.navigate("ChooseSlot", {
        challengeId,
        pitchId,
        gameOptionId: only.id,
      });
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
    const rows = orderPitches(pitches, optionsByPitch, challenge.format, windowMinutes).map(
      (row) =>
        failedIds.has(row.pitch.id)
          ? {
              pitch: row.pitch,
              fromPriceMinor: undefined,
              disabledReason: "Couldn't load its Game Options. Pull down to try again.",
            }
          : row,
    );
    body = (
      <View className="gap-4">
        {rows.map(({ pitch, fromPriceMinor, disabledReason }) => (
          <PitchChoiceCard
            key={pitch.id}
            pitch={pitch}
            distance={distanceWords(
              calculateDistanceKm(
                challenge.approximateArea.lat,
                challenge.approximateArea.lng,
                pitch.lat,
                pitch.lng,
              ),
            )}
            fromPriceMinor={fromPriceMinor}
            disabledReason={disabledReason}
            onPress={() => choose(details.find((d) => d.data?.id === pitch.id)?.data, pitch.id)}
          />
        ))}
      </View>
    );
  }

  return (
    <ScrollView
      className="bg-transparent flex-1"
      contentContainerClassName="gap-5 px-4 pb-10 pt-4"
      refreshControl={<RefreshControl refreshing={pitchesQuery.isRefetching} onRefresh={refresh} />}
    >
      <StepHeader step={1} />
      <View className="gap-1">
        <Text accessibilityRole="header" className="font-sans-semibold text-foreground text-xl">
          Choose a Pitch
        </Text>
        {challenge ? (
          <Text className="text-text-secondary text-sm tabular-nums">
            {[
              formatWhenRange(challenge.startAt, challenge.endAt, now),
              FORMAT_LABEL[challenge.format],
              radiusWords(challenge.radiusKm),
            ].join(" · ")}
          </Text>
        ) : null}
      </View>
      {body}
    </ScrollView>
  );
}
