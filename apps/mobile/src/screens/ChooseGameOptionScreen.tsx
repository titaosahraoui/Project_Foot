import { Button, Dock } from "@/components/stadium";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ArrowRight } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, RefreshControl, ScrollView, Text, View } from "react-native";
import { GameOptionTile, MatchStrip, StepMeter, useBookingChallenge, useBookingPitch } from "../components/booking";
import { ScreenState } from "../components/screen";
import { colors } from "@footconnect/ui";
import { bookingDock, gameOptionsForWindow } from "../lib/booking-flow";
import { useNow } from "../lib/use-now";
import { FONT } from "../theme/font-names";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "ChooseGameOption">;

/**
 * Step 2 of 3: the Pitch's Game Options for the challenge's Format as tiles. One too long for
 * the window is greyed with the reason. The docked button says "Choose a Game Option" in grey
 * until one is chosen, then is the lime Continue.
 */
export function ChooseGameOptionScreen({ route, navigation }: Props) {
  const { challengeId, pitchId } = route.params;
  const now = useNow();
  const { query: challengeQuery, challenge, windowMinutes } = useBookingChallenge(challengeId);
  const pitchQuery = useBookingPitch(pitchId);
  const [chosen, setChosen] = React.useState<string | undefined>(undefined);

  const pitch = pitchQuery.data;
  const fit = challenge && pitch ? gameOptionsForWindow(pitch.gameOptions, challenge.format, windowMinutes) : undefined;
  const selected = fit?.fitting.some((o) => o.id === chosen) ? chosen : undefined;
  const dock = bookingDock({ step: 2, chosen: selected !== undefined });

  const refresh = () => {
    void challengeQuery.refetch();
    void pitchQuery.refetch();
  };

  let body: React.ReactNode;
  if (challengeQuery.isLoading || pitchQuery.isLoading) {
    body = <ScreenState state="loading" />;
  } else if (challengeQuery.isError || pitchQuery.isError || !fit || !pitch) {
    body = <ScreenState state="error" onRetry={refresh} />;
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
      <View accessibilityRole="radiogroup" accessibilityLabel="Game Options" style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {fit.fitting.map((option) => (
          <GameOptionTile key={option.id} option={option} chosen={option.id === selected} onPress={() => setChosen(option.id)} />
        ))}
        {fit.tooLong.map(({ option, reason }) => (
          <GameOptionTile key={option.id} option={option} chosen={false} disabledReason={reason} onPress={() => {}} />
        ))}
      </View>
    );
  }

  const go = () => {
    if (selected) {
      navigation.navigate("ChooseSlot", { challengeId, pitchId, gameOptionId: selected });
    } else if (Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibilityWithOptions(dock.label, { queue: true });
    }
  };

  return (
    <View className="bg-transparent flex-1">
      <ScrollView
        contentContainerStyle={{ gap: 16, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={pitchQuery.isRefetching} onRefresh={refresh} />}
      >
        {challenge ? <MatchStrip challenge={challenge} now={now} /> : null}
        <StepMeter step={2} />
        {pitch ? (
          <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary }}>{`${pitch.name} · ${pitch.address}`}</Text>
        ) : null}
        {body}
      </ScrollView>
      {fit ? (
        <Dock>
          <Button variant={dock.variant} label={dock.label} icon={selected ? ArrowRight : undefined} onPress={go} />
        </Dock>
      ) : null}
    </View>
  );
}
