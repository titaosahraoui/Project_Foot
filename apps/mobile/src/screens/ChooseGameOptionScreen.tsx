import { Button } from "@/components/ui/button";
import { RadioGroup } from "@/components/ui/radio-group";
import { Text } from "@/components/ui/text";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import * as React from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  GameOptionRow,
  StepHeader,
  useBookingChallenge,
  useBookingPitch,
} from "../components/booking";
import { ScreenState } from "../components/screen";
import { gameOptionsForWindow } from "../lib/booking-flow";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "ChooseGameOption">;

/** Step 2 of 3: the Pitch's Game Options for the challenge's Format; those too long are disabled. */
export function ChooseGameOptionScreen({ route, navigation }: Props) {
  const { challengeId, pitchId } = route.params;
  const insets = useSafeAreaInsets();
  const { query: challengeQuery, challenge, windowMinutes } = useBookingChallenge(challengeId);
  const pitchQuery = useBookingPitch(pitchId);
  const [chosen, setChosen] = React.useState<string | undefined>(undefined);

  const pitch = pitchQuery.data;
  const fit =
    challenge && pitch
      ? gameOptionsForWindow(pitch.gameOptions, challenge.format, windowMinutes)
      : undefined;
  const selected = fit?.fitting.some((o) => o.id === chosen) ? chosen : undefined;

  let body: React.ReactNode;
  if (challengeQuery.isLoading || pitchQuery.isLoading) {
    body = <ScreenState state="loading" />;
  } else if (challengeQuery.isError || pitchQuery.isError || !fit || !pitch) {
    body = (
      <ScreenState
        state="error"
        onRetry={() => {
          void challengeQuery.refetch();
          void pitchQuery.refetch();
        }}
      />
    );
  } else if (fit.fitting.length === 0 && fit.tooLong.length === 0) {
    body = (
      <ScreenState
        state="empty"
        title="No Game Option for this Format"
        message="This Pitch no longer offers your Format. Go back and choose another Pitch."
      />
    );
  } else {
    body = (
      <RadioGroup
        value={selected ?? ""}
        onValueChange={setChosen}
        accessibilityLabel="Game Options"
      >
        {fit.fitting.map((option) => (
          <GameOptionRow
            key={option.id}
            option={option}
            selected={option.id === selected}
            onSelect={() => setChosen(option.id)}
          />
        ))}
        {fit.tooLong.map(({ option, reason }) => (
          <GameOptionRow
            key={option.id}
            option={option}
            selected={false}
            disabledReason={reason}
            onSelect={() => {}}
          />
        ))}
      </RadioGroup>
    );
  }

  return (
    <View className="bg-transparent flex-1">
      <ScrollView
        contentContainerClassName="gap-5 px-4 pb-6 pt-4"
        refreshControl={
          <RefreshControl
            refreshing={pitchQuery.isRefetching}
            onRefresh={() => {
              void challengeQuery.refetch();
              void pitchQuery.refetch();
            }}
          />
        }
      >
        <StepHeader step={2} />
        <View className="gap-1">
          <Text accessibilityRole="header" className="font-sans-semibold text-foreground text-xl">
            Choose a Game Option
          </Text>
          {pitch ? (
            <Text className="text-text-secondary text-sm">{`${pitch.name} · ${pitch.address}`}</Text>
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
            navigation.navigate("ChooseSlot", {
              challengeId,
              pitchId,
              gameOptionId: selected,
            })
          }
        >
          <Text>Continue</Text>
        </Button>
      </View>
    </View>
  );
}
