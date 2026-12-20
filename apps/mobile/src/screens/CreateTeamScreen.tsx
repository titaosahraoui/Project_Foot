import { FormField, type InputRef } from "@/components/forms";
import { ApiProblem } from "@/components/auth";
import { Button, Panel } from "@/components/stadium";
import { Input } from "@/components/ui/input";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, Text } from "react-native";
import { api } from "../lib/api";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { queryKeys } from "../lib/query-keys";
import { checkTeamName } from "../lib/team-forms";
import { FONT } from "../theme/font-names";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "CreateTeam">;

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

/**
 * New Team: one field, the Team's name, on a raised panel. You become its Captain. In the Team
 * tab the new Team then shows there; elsewhere its Team page replaces this one.
 */
export function CreateTeamScreen({ navigation }: Props) {
  const queryClient = useQueryClient();
  const [name, setName] = React.useState("");
  const [attempted, setAttempted] = React.useState(false);
  const nameRef = React.useRef<InputRef>(null);

  const create = useMutation({
    mutationFn: (input: { name: string }) => api.createTeam(input),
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
    create.mutate(checked.input);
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
        <Button variant="lime" label="Create Team" busy={create.isPending} onPress={submit} />
      </Panel>
    </ScrollView>
  );
}
