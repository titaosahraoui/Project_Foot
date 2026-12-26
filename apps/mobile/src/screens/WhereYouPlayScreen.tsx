import { ApiProblem } from "@/components/auth";
import { Button, haptics } from "@/components/stadium";
import type { City, Coordinates, UpdateProfileInput } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { usePreventRemove } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WhereYouPlayFields } from "../components/profile";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { queryKeys } from "../lib/query-keys";
import { saveProblem } from "../lib/save-problem";
import { checkWhereYouPlay, mayLeaveWhereYouPlay } from "../lib/where-you-play";
import type { SharedPagesParamList } from "../navigation";
import { FONT } from "../theme/font-names";

type Props = NativeStackScreenProps<SharedPagesParamList, "WhereYouPlay">;

/**
 * "Where do you play?": the cities, then "Use my location" if the Player likes, and the lime Save.
 * It comes up by itself (`use-where-you-play-question.ts`), and stays until a city is saved. Only
 * when saving fails does it offer Not now, so a Player is never locked out of the app.
 */
export function WhereYouPlayScreen({ navigation }: Props) {
  const { user, setUser } = useAuth();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const [cities, setCities] = React.useState<City[]>([]);
  const [location, setLocation] = React.useState<Coordinates | null>();
  const [attempted, setAttempted] = React.useState(false);

  const save = useMutation({
    mutationFn: (input: UpdateProfileInput) => api.updateMyProfile(input),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.me(updated.id), updated);
      setUser(updated);
      haptics.success();
    },
    onError: (error) => {
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions(`Couldn't save. ${saveProblem(error)}`, { queue: true });
      }
    },
  });

  const mayLeave = mayLeaveWhereYouPlay({ cities: user?.cities, saveFailed: save.isError });
  // The swipe, Android's back button and goBack.
  usePreventRemove(!mayLeave, () => undefined);
  // Close once a city is saved, after the line above has let go of the page.
  const answered = user !== null && user.cities.length > 0;
  React.useEffect(() => {
    if (answered) navigation.goBack();
  }, [answered, navigation]);

  if (!user) return null;

  const checked = checkWhereYouPlay({ cities, location });
  const problems = attempted && !checked.ok ? checked.problems : [];

  const submit = () => {
    if (save.isPending) return;
    setAttempted(true);
    if (checked.ok) {
      save.mutate(checked.input);
    } else if (Platform.OS !== "web") {
      const message = `${problemCountAnnouncement(checked.problems.length)}. ${checked.problems[0]!.message}`;
      AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
    }
  };

  return (
    <ScrollView
      className="bg-background"
      contentContainerStyle={{ padding: 20, paddingTop: 28, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 20 }}
    >
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 34, lineHeight: 38, textTransform: "uppercase", color: colors.textPrimary }}>
          Where do you play?
        </Text>
        <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
          Choose every city you play in, starting with your main one. You can change this in your profile.
        </Text>
      </View>

      <WhereYouPlayFields
        profile={user}
        cities={cities}
        onCitiesChange={setCities}
        location={location}
        onLocationChange={setLocation}
        error={problemFor(problems, "cities")}
      />

      <ApiProblem title={save.isError ? "Couldn't save" : undefined} message={save.isError ? saveProblem(save.error) : undefined} />

      <View style={{ gap: 8 }}>
        <Button variant="lime" label="Save" haptic="none" busy={save.isPending} onPress={submit} />
        {save.isError ? <Button variant="plain" label="Not now" onPress={() => navigation.goBack()} /> : null}
      </View>
    </ScrollView>
  );
}
