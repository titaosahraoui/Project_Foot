import { ApiProblem } from "@/components/auth";
import { ScreenState } from "@/components/screen";
import { Button } from "@/components/stadium";
import { BOOKING_MESSAGE_MAX_LENGTH, tournamentActions } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { refreshTournament, TextField, useTournament, useTournamentEntries } from "../components/tournament";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { problemFor } from "../lib/form-problems";
import { useCommandKeys } from "../lib/idempotency";
import { cancelLines, checkReason, removeLines } from "../lib/tournament-hosting";
import { useNow } from "../lib/use-now";
import type { SharedPagesParamList } from "../navigation";
import { FONT } from "../theme/font-names";

type Props = NativeStackScreenProps<SharedPagesParamList, "TournamentReason">;

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

/**
 * The sheet before the Host cancels the tournament, or with an Entry removes its Team: what it
 * changes, whom to pay back, and the reason the Captains read. Neither button is ever lime.
 */
export function TournamentReasonScreen({ route, navigation }: Props) {
  const { tournamentId, entryId } = route.params;
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { keyFor, settle } = useCommandKeys();
  const now = useNow();
  const [reason, setReason] = React.useState("");
  const [attempted, setAttempted] = React.useState(false);

  const { data: tournament, ...tournamentQuery } = useTournament(tournamentId);
  const actions = tournament ? tournamentActions(tournament, user?.id ?? "") : new Set();
  const { data: entries, ...entriesQuery } = useTournamentEntries(tournamentId, actions.has("markEntryFees"));
  const entry = entries?.find(({ id }) => id === entryId);
  const check = checkReason(reason);
  const error = attempted && !check.ok ? problemFor(check.problems, "reason") : undefined;

  const send = useMutation({
    mutationFn: async (input: { reason: string }) => {
      const key = keyFor(input);
      if (entryId) await api.removeTournamentEntry(tournamentId, entryId, input, key);
      else await api.cancelTournament(tournamentId, input, key);
    },
    onSuccess: () => {
      settle();
      if (Platform.OS !== "web") {
        AccessibilityInfo.announceForAccessibilityWithOptions(entry ? `${entry.team.name} is removed` : "The tournament is cancelled", { queue: true });
      }
      navigation.goBack();
    },
    onError: (err) => {
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(errorText(err), { queue: true });
    },
    onSettled: () => refreshTournament(queryClient, tournamentId),
  });

  const body = () => {
    if (!tournament || !entries) {
      if (tournamentQuery.isError || entriesQuery.isError) {
        return <ScreenState state="error" onRetry={() => void Promise.all([tournamentQuery.refetch(), entriesQuery.refetch()])} />;
      }
      if (!tournament || actions.has("markEntryFees")) return <ScreenState state="loading" />;
    }
    // Once sent, the sheet stays as it was while it closes.
    const canSend = entryId ? actions.has("removeTeams") && entry?.state === "ACCEPTED" : actions.has("cancel");
    if (!canSend && !send.isSuccess) return <ScreenState state="empty" message="This can't be done any more." />;
    const lines = entry ? removeLines(tournament, entry, now) : cancelLines(tournament, entries ?? []);
    return (
      <>
        {lines.map((line) => (
          <Text key={line} style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
            {line}
          </Text>
        ))}
        <TextField
          label="Reason"
          nativeID="host-reason"
          multiline
          description={entry ? "Its Captain reads it." : "The Captains and the Pitch Owner read it."}
          maxLength={BOOKING_MESSAGE_MAX_LENGTH + 20}
          error={error}
          value={reason}
          onChangeText={setReason}
        />
        <ApiProblem title={send.isError ? "Couldn't save this" : undefined} message={send.isError ? errorText(send.error) : undefined} />
        <Button
          variant="outline"
          label={entryId ? "Remove the Team" : "Cancel the tournament"}
          busy={send.isPending}
          disabled={send.isSuccess}
          onPress={() => {
            setAttempted(true);
            if (check.ok) send.mutate(check.input);
            else if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(check.problems[0]!.message, { queue: true });
          }}
        />
      </>
    );
  };

  return (
    <ScrollView
      className="bg-background"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ padding: 20, paddingTop: 28, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 16 }}
    >
      <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 30, lineHeight: 34, textTransform: "uppercase", color: colors.textPrimary }}>
        {entryId ? `Remove ${entry?.team.name ?? "the Team"}?` : `Cancel ${tournament?.name ?? "the tournament"}?`}
      </Text>
      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary }}>{"This can't be undone."}</Text>
      {body()}
      <Button variant="plain" label={entryId ? "Keep the Team" : "Keep the tournament"} disabled={send.isPending} onPress={() => navigation.goBack()} />
    </ScrollView>
  );
}
