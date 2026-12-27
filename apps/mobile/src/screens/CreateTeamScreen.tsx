import { FormField, type InputRef } from "@/components/forms";
import { ApiProblem } from "@/components/auth";
import { CityTiles } from "@/components/profile/CityTiles";
import { ScreenState } from "@/components/screen";
import { Button, Panel } from "@/components/stadium";
import { Input } from "@/components/ui/input";
import type { City, CreateTeamInput } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, Text } from "react-native";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { isGone } from "../lib/notification-center";
import { queryKeys } from "../lib/query-keys";
import { checkTeamName } from "../lib/team-forms";
import { useOpenCities } from "../lib/use-open-cities";
import { cityTiles, defaultHomeCity } from "../lib/where-you-play";
import { FONT } from "../theme/font-names";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "CreateTeam">;

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

/**
 * New Team: the Team's name and its home city, on a raised panel. The city starts as the Captain's
 * first. You become its Captain. In the Team tab the new Team then shows there; elsewhere its Team
 * page replaces this one. With an API from before cities there is only the name.
 */
export function CreateTeamScreen({ navigation }: Props) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const openCities = useOpenCities(true);
  const [name, setName] = React.useState("");
  const [chosenCity, setChosenCity] = React.useState<City>();
  const homeCity = chosenCity ?? defaultHomeCity(user?.cities, openCities.data?.openCities);
  // The city can't be changed later, so never send or default to one the Captain hasn't seen.
  const citiesUnseen = !openCities.data && !isGone(openCities.error);
  const [attempted, setAttempted] = React.useState(false);
  const nameRef = React.useRef<InputRef>(null);

  const create = useMutation({
    mutationFn: (input: CreateTeamInput) => api.createTeam(input),
    onSuccess: (team) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myTeams });
      const routeNames: readonly string[] = navigation.getState().routeNames;
      if (routeNames.includes("TeamsList")) {
        (navigation as unknown as { popTo: (name: string, params: object) => void }).popTo("TeamsList", { teamId: team.id });
      } else {
        navigation.replace("TeamDetail", { teamId: team.id });
      }
    },
  });

  // Problems appear after the first submit, then update as the Player types.
  const checked = checkTeamName(name);
  const problems = attempted && !checked.ok ? checked.problems : [];

  const submit = () => {
    setAttempted(true);
    if (!checked.ok) {
      nameRef.current?.focus();
      if (Platform.OS !== "web") {
        AccessibilityInfo.announceForAccessibilityWithOptions(problemCountAnnouncement(checked.problems.length), {
          queue: true,
        });
      }
      return;
    }
    if (citiesUnseen) return;
    create.mutate({ ...checked.input, ...(homeCity ? { city: homeCity } : {}) });
  };
  const nameError = problemFor(problems, "name");

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 32, gap: 18 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
        You'll be its Captain. You can invite Players and set its Lineup next.
      </Text>

      <ApiProblem title="Couldn't create the Team" message={create.isError ? errorText(create.error) : undefined} />

      <Panel>
        <FormField label="Team name" nativeID="team-name" description="2 to 50 characters." error={nameError}>
          <Input
            ref={nameRef}
            value={name}
            onChangeText={setName}
            aria-labelledby="team-name"
            accessibilityLabel="Team name"
            aria-invalid={Boolean(nameError)}
            className={nameError ? "border-destructive" : undefined}
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={submit}
            maxLength={60}
          />
        </FormField>
        {isGone(openCities.error) ? null : (
          <FormField
            label="Home city"
            nativeID="team-city"
            description="It decides the Team's Leaderboard and where it starts to search. You can't change it later."
          >
            {openCities.data ? (
              <CityTiles
                single
                label="Home city"
                tiles={cityTiles(openCities.data.openCities, homeCity ? [homeCity] : [])}
                onToggle={setChosenCity}
              />
            ) : openCities.isError ? (
              <ScreenState state="error" onRetry={() => void openCities.refetch()} />
            ) : (
              <ScreenState state="loading" />
            )}
          </FormField>
        )}
        <Button variant="lime" label="Create Team" busy={create.isPending} disabled={citiesUnseen} onPress={submit} />
      </Panel>
    </ScrollView>
  );
}
