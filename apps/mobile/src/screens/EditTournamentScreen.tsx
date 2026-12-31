import { ApiProblem } from "@/components/auth";
import { ScreenState } from "@/components/screen";
import { Button, Panel } from "@/components/stadium";
import { tournamentActions, type PlayerTournament, type TournamentEntry } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AccessibilityInfo, KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { EntryTermsFields, refreshTournament, TextField, useTournament, useTournamentEntries } from "../components/tournament";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { checkTournamentEdit, editableTerms, entryTermsOf, type TournamentEditValues } from "../lib/tournament-hosting";
import { tournamentDates } from "../lib/tournaments";
import { useNow } from "../lib/use-now";
import type { SharedPagesParamList } from "../navigation";
import { FONT } from "../theme/font-names";

type Props = NativeStackScreenProps<SharedPagesParamList, "EditTournament">;

function announce(message: string) {
  if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
}

function EditForm({ tournament, entries, onSaved }: { tournament: PlayerTournament; entries: readonly TournamentEntry[]; onSaved: () => void }) {
  const queryClient = useQueryClient();
  const now = useNow();
  // What the form started from. Another phone may change the tournament meanwhile, and only what is
  // changed here is sent.
  const [opened] = React.useState(tournament);
  const [values, setValues] = React.useState<TournamentEditValues>(() => entryTermsOf(opened));
  const [attempted, setAttempted] = React.useState(false);
  const change = (changed: Partial<TournamentEditValues>) => setValues((v) => ({ ...v, ...changed }));
  const can = editableTerms(tournament, entries, now);
  const check = checkTournamentEdit(values, { ...opened, matches: tournament.matches }, can, new Date());
  const problems = attempted && !check.ok ? check.problems : [];

  const save = useMutation({
    mutationFn: async () => {
      if (!check.ok) throw new Error(check.problems[0]?.message);
      if (Object.keys(check.input).length > 0) await api.updateTournament(tournament.id, check.input);
    },
    onSuccess: () => {
      announce("Changes saved");
      onSaved();
    },
    onError: (err) => {
      if (Platform.OS === "ios") announce(err.message);
    },
    // Also after a refusal: a Team may have been accepted, or the draw made, since the form opened.
    onSettled: () => refreshTournament(queryClient, tournament.id),
  });

  const submit = () => {
    setAttempted(true);
    save.reset();
    if (check.ok) save.mutate();
    else announce(problemCountAnnouncement(check.problems.length));
  };

  return (
    <KeyboardAvoidingView className="bg-transparent flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 18 }}>
        <Panel>
          <TextField
            label="Name"
            nativeID="edit-name"
            maxLength={80}
            error={problemFor(problems, "name")}
            value={values.name}
            onChangeText={(name) => change({ name })}
          />
          <EntryTermsFields
            values={values}
            onChange={change}
            can={can}
            firstKickOff={tournamentDates(tournament.matches).startAt}
            now={now}
            problems={problems}
            feeHelp="0 if it's free. You collect it: FootConnect doesn't."
          />
        </Panel>
        {can.fee ? null : (
          <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>
            The Entry Fee and the prize can&apos;t change once a Team is accepted or has paid.
          </Text>
        )}
        <ApiProblem
          title={save.isError ? "Couldn't save the changes" : undefined}
          message={
            save.isError
              ? save.error.message || "Check your connection and try again."
              : problems.length > 0
                ? problemCountAnnouncement(problems.length)
                : undefined
          }
        />
        <Button variant="lime" label="Save changes" busy={save.isPending} disabled={save.isSuccess} onPress={submit} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** The Host changes the name, the note, and what no Team counts on yet. */
export function EditTournamentScreen({ route, navigation }: Props) {
  const { tournamentId } = route.params;
  const { user } = useAuth();
  const { data: tournament, ...tournamentQuery } = useTournament(tournamentId);
  const canEdit = tournament !== undefined && tournamentActions(tournament, user?.id ?? "").has("edit");
  const { data: entries, ...entriesQuery } = useTournamentEntries(tournamentId, canEdit);

  if (tournament && entries && canEdit) return <EditForm tournament={tournament} entries={entries} onSaved={navigation.goBack} />;
  return (
    <View style={{ flex: 1, padding: 16 }}>
      {tournamentQuery.isError || entriesQuery.isError ? (
        <ScreenState state="error" onRetry={() => void Promise.all([tournamentQuery.refetch(), canEdit && entriesQuery.refetch()])} />
      ) : tournament && !canEdit ? (
        <ScreenState state="empty" message="You can't change this tournament now." />
      ) : (
        <ScreenState state="loading" />
      )}
    </View>
  );
}
