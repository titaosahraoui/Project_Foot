import { ApiProblem } from "@/components/auth";
import { ChoiceSelect, FormField, PasswordField, type InputRef } from "@/components/forms";
import { ConfirmDialog, ScreenState } from "@/components/screen";
import { Button, Panel } from "@/components/stadium";
import type { DeleteAccountInput } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, Text } from "react-native";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { PROVIDER_NAMES } from "../lib/external-sign-in";
import { captainField, checkDeleteAccount, deletionPlan, listNames } from "../lib/delete-account";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { CANT_CONFIRM, howToConfirm, toProof } from "../lib/my-sign-in-methods";
import { queryKeys } from "../lib/query-keys";
import { phonePlatform, useAskProvider, useMethodStates } from "../lib/use-external-sign-in";
import { useMySignInMethods } from "../lib/use-my-sign-in-methods";
import { FONT } from "../theme/font-names";

const PROBLEM_TITLE = "Couldn't delete your account";

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

function Body({ children }: { children: React.ReactNode }) {
  return (
    <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>{children}</Text>
  );
}

/**
 * Delete account: what goes, what stays, a new Captain for each Team that has other Players, and
 * the password, or a fresh Google or Apple sign-in for a Player without one. It asks once more before
 * deleting. Afterwards the sign-in screen says it's done.
 */
export function DeleteAccountScreen() {
  const { user, deleteAccount } = useAuth();
  const teams = useQuery({
    queryKey: queryKeys.myTeams,
    queryFn: () => api.getMyTeams(),
    refetchOnMount: "always",
  });
  const methods = useMySignInMethods();
  const states = useMethodStates();
  const askProvider = useAskProvider();
  const [newCaptains, setNewCaptains] = React.useState<Record<string, string>>({});
  const [password, setPassword] = React.useState("");
  const [attempted, setAttempted] = React.useState(false);
  const [asking, setAsking] = React.useState(false);
  const passwordRef = React.useRef<InputRef>(null);

  const confirmWith = methods.data ? howToConfirm(methods.data, states) : "checking";
  const provider = confirmWith === "google" || confirmWith === "apple" ? confirmWith : null;

  const remove = useMutation({
    mutationFn: async (input: DeleteAccountInput) => {
      if (provider === null) return deleteAccount(input);
      const credential = await askProvider(provider);
      if (credential) await deleteAccount({ ...input, signIn: toProof(credential, phonePlatform) });
    },
    onError: (error) => {
      // A Team or a Sign-in method may have changed since the page opened.
      void teams.refetch();
      void methods.refetch();
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions(`${PROBLEM_TITLE}. ${errorText(error)}`, { queue: true });
      }
    },
  });

  if (!teams.data || !methods.data || confirmWith === "checking") {
    return teams.isError || methods.isError ? (
      <ScreenState
        state="error"
        onRetry={() => {
          void teams.refetch();
          void methods.refetch();
        }}
      />
    ) : (
      <ScreenState state="loading" />
    );
  }

  const plan = deletionPlan(teams.data, user?.id);
  // Problems appear after the first submit, then update as the Player answers.
  const checked = checkDeleteAccount(plan, {
    password: confirmWith === "password" ? password : undefined,
    newCaptains,
  });
  const problems = attempted && !checked.ok ? checked.problems : [];

  const submit = () => {
    setAttempted(true);
    if (!checked.ok) {
      if (checked.problems[0]?.field === "password") passwordRef.current?.focus();
      if (Platform.OS !== "web") {
        AccessibilityInfo.announceForAccessibilityWithOptions(problemCountAnnouncement(checked.problems.length), {
          queue: true,
        });
      }
      return;
    }
    setAsking(true);
  };

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 32, gap: 18 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Panel title="What goes">
        <Body>
          Your name, email, picture, bio, cities, location, messages and notifications. You're signed out everywhere, and
          you leave your Teams.
        </Body>
      </Panel>

      <Panel title="What stays">
        <Body>
          The matches you played, with their scores and Elo, because they belong to both Teams. They show "Deleted
          player" instead of your name.
        </Body>
      </Panel>

      {plan.toArchive.length > 0 ? (
        <Panel title={plan.toArchive.length === 1 ? "Your Team is archived" : "Your Teams are archived"}>
          <Body>
            You're the only Player in {listNames(plan.toArchive)}. Open challenges and upcoming Bookings are cancelled, and
            the other Teams and Pitch Owners are told.
          </Body>
        </Panel>
      ) : null}

      {plan.toHandOver.length > 0 ? (
        <Panel title="Who takes over?">
          <Body>The new Captain takes over the Team's challenges, Bookings and scores.</Body>
          {plan.toHandOver.map(({ teamId, name, players }) => {
            const field = captainField(teamId);
            const label = `New Captain of ${name}`;
            const error = problemFor(problems, field);
            return (
              <FormField key={teamId} label={label} nativeID={field} error={error}>
                <ChoiceSelect
                  nativeID={field}
                  label={label}
                  choices={players}
                  value={newCaptains[teamId] ?? ""}
                  onChange={(userId) => setNewCaptains((all) => ({ ...all, [teamId]: userId }))}
                  invalid={Boolean(error)}
                />
              </FormField>
            );
          })}
        </Panel>
      ) : null}

      <Panel title="Delete for good">
        <Body>This can't be undone. You can register again with the same email, but you start from zero.</Body>
        {confirmWith === "password" ? (
          <PasswordField
            nativeID="delete-account-password"
            inputRef={passwordRef}
            value={password}
            onChangeText={setPassword}
            error={problemFor(problems, "password")}
            placeholder="Your password"
            autoComplete="current-password"
            textContentType="password"
            onSubmitEditing={submit}
          />
        ) : provider ? (
          <Body>{`You'll sign in with ${PROVIDER_NAMES[provider]} once more, to show it's you.`}</Body>
        ) : (
          <Body>{CANT_CONFIRM}</Body>
        )}
        <ApiProblem title={PROBLEM_TITLE} message={remove.isError ? errorText(remove.error) : undefined} />
        <Button variant="outline" label="Delete account" icon={Trash2} busy={remove.isPending} disabled={confirmWith === null} onPress={submit} />
      </Panel>

      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Delete your account?"
        description="It's deleted at once, and nobody can bring it back."
        confirmLabel="Delete account"
        cancelLabel="Keep my account"
        onConfirm={() => checked.ok && remove.mutate(checked.input)}
      />
    </ScrollView>
  );
}
