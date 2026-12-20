import { FormField, type InputRef } from "@/components/forms";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, View } from "react-native";
import { api } from "../lib/api";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { queryKeys } from "../lib/query-keys";
import { checkTeamName } from "../lib/team-forms";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "CreateTeam">;

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

/** New Team: one field, the Team's name. You become its Captain. */
export function CreateTeamScreen({ navigation }: Props) {
  const queryClient = useQueryClient();
  const [name, setName] = React.useState("");
  const [attempted, setAttempted] = React.useState(false);
  const nameRef = React.useRef<InputRef>(null);

  const create = useMutation({
    mutationFn: (input: { name: string }) => api.createTeam(input),
    onSuccess: (team) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myTeams });
      navigation.replace("TeamDetail", { teamId: team.id });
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
    <ScrollView className="bg-transparent flex-1" contentContainerClassName="gap-5 px-4 pb-10 pt-6" keyboardShouldPersistTaps="handled">
      <Text className="text-text-secondary text-base">You'll be its Captain. You can invite Players next.</Text>

      <View accessibilityLiveRegion="polite" collapsable={false}>
        {create.isError ? (
          <Alert variant="destructive" icon={CircleAlert}>
            <AlertTitle>Couldn't create the Team</AlertTitle>
            <AlertDescription>{errorText(create.error)}</AlertDescription>
          </Alert>
        ) : null}
      </View>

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

      <Button className="h-auto min-h-12 w-full" disabled={create.isPending} onPress={submit}>
        <Text>{create.isPending ? "Creating…" : "Create Team"}</Text>
      </Button>
    </ScrollView>
  );
}
