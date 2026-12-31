import { ScreenState } from "@/components/screen";
import { PressBounce } from "@/components/stadium";
import { CITIES } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { CommonActions } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChosenMark } from "../components/booking";
import { SectionHeading } from "../components/home";
import { api } from "../lib/api";
import { FORMAT_LABEL } from "../lib/booking-flow";
import { queryKeys } from "../lib/query-keys";
import { pitchesToHost } from "../lib/tournament-hosting";
import type { HostPitchPick, SharedPagesParamList } from "../navigation";
import { FONT } from "../theme/font-names";

type Props = NativeStackScreenProps<SharedPagesParamList, "HostPitch">;

/** The Pitch sheet of Host a tournament: every Pitch with the Format, by city. Choosing one closes it. */
export function HostPitchScreen({ route, navigation }: Props) {
  const { format, cities, chosenId, sourceKey } = route.params;
  const insets = useSafeAreaInsets();
  const pitchesQuery = useQuery({ queryKey: queryKeys.pitchesToHost(format), queryFn: () => api.getPitches({ format }) });
  const groups = pitchesToHost(pitchesQuery.data ?? [], cities);

  const choose = ({ id, name, address }: Omit<HostPitchPick, "format">) => {
    const pick: HostPitchPick = { id, name, address, format };
    navigation.dispatch({ ...CommonActions.setParams({ pick }), source: sourceKey });
    navigation.goBack();
  };

  return (
    <ScrollView
      className="bg-background"
      contentContainerStyle={{ padding: 20, paddingTop: 28, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 20 }}
    >
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 34, lineHeight: 38, textTransform: "uppercase", color: colors.textPrimary }}>
          Choose a Pitch
        </Text>
        <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
          Its Pitch Owner gets your proposal. Only Teams from its city can enter.
        </Text>
      </View>
      {pitchesQuery.isPending ? (
        <ScreenState state="loading" />
      ) : pitchesQuery.isError ? (
        <ScreenState state="error" onRetry={() => void pitchesQuery.refetch()} />
      ) : groups.length === 0 ? (
        <ScreenState state="empty" message={`No Pitch in ${cities.map((city) => CITIES[city].name).join(" or ")} has ${FORMAT_LABEL[format]} yet.`} />
      ) : (
        groups.map(({ city, pitches }) => (
          <View key={city} style={{ gap: 10 }}>
            <SectionHeading>{CITIES[city].name}</SectionHeading>
            <View role="radiogroup" accessibilityLabel={`Pitches in ${CITIES[city].name}`} style={{ gap: 8 }}>
              {pitches.map((pitch) => {
                const isChosen = pitch.id === chosenId;
                return (
                  <PressBounce
                    key={pitch.id}
                    role="radio"
                    accessibilityLabel={`${pitch.name}, ${pitch.address}`}
                    accessibilityState={{ checked: isChosen }}
                    onPress={() => choose(pitch)}
                    scaleTo={0.98}
                    style={{
                      minHeight: 56,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      padding: 12,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: isChosen ? colors.textPrimary : colors.borderDefault,
                    }}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>{pitch.name}</Text>
                      <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>{pitch.address}</Text>
                    </View>
                    {isChosen ? <ChosenMark /> : null}
                  </PressBounce>
                );
              })}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}
