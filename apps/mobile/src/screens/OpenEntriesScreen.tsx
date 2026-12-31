import { ApiProblem } from "@/components/auth";
import { ScreenState } from "@/components/screen";
import { Button, haptics, Panel } from "@/components/stadium";
import type { TournamentProposal } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AccessibilityInfo, KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { EntryTermsFields, showProposal, useOpenedTournament, useProposal } from "../components/tournament";
import { api } from "../lib/api";
import { problemCountAnnouncement } from "../lib/form-problems";
import { useCommandKeys } from "../lib/idempotency";
import { noteWaitStarted } from "../lib/player-activity";
import { queryKeys } from "../lib/query-keys";
import { checkEntryTerms, entryTermsDefaults, offerPrice } from "../lib/tournament-hosting";
import { tournamentDates } from "../lib/tournaments";
import { useNow } from "../lib/use-now";
import type { SharedPagesParamList } from "../navigation";
import { FONT } from "../theme/font-names";

type Props = NativeStackScreenProps<SharedPagesParamList, "OpenEntries">;

function announce(message: string) {
  if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
}

function OpenEntriesForm({
  proposal,
  offer,
  respondBy,
}: { proposal: TournamentProposal; offer: NonNullable<TournamentProposal["offer"]>; respondBy: string }) {
  const queryClient = useQueryClient();
  const { keyFor, settle } = useCommandKeys();
  const now = useNow();
  const firstKickOff = tournamentDates(offer.matches).startAt;
  const [values, setValues] = React.useState(() => entryTermsDefaults(firstKickOff));
  const [attempted, setAttempted] = React.useState(false);
  const check = checkEntryTerms(values, firstKickOff, new Date());
  const problems = attempted && !check.ok ? check.problems : [];
  const { total, share } = offerPrice(offer, proposal.places);

  const confirm = useMutation({
    mutationFn: async () => {
      if (!check.ok) throw new Error(check.problems[0]?.message);
      // The API refuses it when the Pitch Owner has sent another offer since.
      const input = { ...check.input, respondBy };
      return api.confirmTournamentOffer(proposal.id, input, keyFor(input));
    },
    onSuccess: (saved) => {
      settle();
      haptics.success();
      announce("Entries are open");
      noteWaitStarted();
      showProposal(queryClient, saved);
    },
    onError: (err) => {
      if (Platform.OS === "ios") announce(err.message);
      // It may have been withdrawn, or confirmed on another phone.
      void queryClient.invalidateQueries({ queryKey: queryKeys.tournamentProposal(proposal.id) });
    },
  });

  const submit = () => {
    setAttempted(true);
    confirm.reset();
    if (check.ok) confirm.mutate();
    else announce(problemCountAnnouncement(check.problems.length));
  };

  return (
    <KeyboardAvoidingView className="bg-transparent flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 18 }}>
        <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
          {`You take the offer for ${proposal.name}. You collect the Entry Fee and give the prize. FootConnect doesn't.`}
        </Text>
        <Panel>
          <EntryTermsFields
            values={values}
            onChange={(changed) => setValues((v) => ({ ...v, ...changed }))}
            can={{ fee: true, closing: true }}
            firstKickOff={firstKickOff}
            now={now}
            problems={problems}
            feeHelp={share ? `0 if it's free. The Price is ${total}: ${share}.` : "0 if it's free."}
          />
        </Panel>
        <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>
          {`${share ? `From now on you owe the Pitch Owner the Price of ${total}, whatever Teams enter. ` : ""}Teams can ask to enter at once, and you answer each of them.`}
        </Text>
        <ApiProblem
          title={confirm.isError ? "Couldn't open entries" : undefined}
          message={
            confirm.isError
              ? confirm.error.message || "Check your connection and try again."
              : problems.length > 0
                ? problemCountAnnouncement(problems.length)
                : undefined
          }
        />
        <Button variant="lime" label="Confirm and open entries" haptic="none" busy={confirm.isPending} disabled={confirm.isSuccess} onPress={submit} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/**
 * What the Host adds to an offer to take it: the Entry Fee, the prize and when entries close. It's
 * about the one offer they read: another one is never taken from here.
 */
export function OpenEntriesScreen({ route }: Props) {
  const { proposalId, respondBy } = route.params;
  const { data: proposal, ...proposalQuery } = useProposal(proposalId);

  const isOpened = useOpenedTournament(proposal);

  if (proposal?.offer && proposal.respondBy === respondBy) return <OpenEntriesForm proposal={proposal} offer={proposal.offer} respondBy={respondBy} />;
  return (
    <View style={{ flex: 1, padding: 16 }}>
      {proposalQuery.isPending || isOpened ? (
        <ScreenState state="loading" />
      ) : proposal ? (
        <ScreenState state="empty" title="This offer is over" message="The Pitch Owner withdrew it, or the time to answer has passed. Go back to see where it stands." />
      ) : (
        <ScreenState state="error" onRetry={() => void proposalQuery.refetch()} />
      )}
    </View>
  );
}
