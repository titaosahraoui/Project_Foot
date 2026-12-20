import { ApiProblem } from "@/components/auth";
import { FormField, type InputRef } from "@/components/forms";
import { ScreenState } from "@/components/screen";
import { Button, Eyebrow, haptics, KindChip, raisedSurface } from "@/components/stadium";
import { Textarea } from "@/components/ui/textarea";
import type { BookingTeamOutcome } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, Flag } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../lib/api";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { checkDispute } from "../lib/match-forms";
import { queryKeys } from "../lib/query-keys";
import { outcomeStatus, outcomeWords } from "../lib/status-words";
import { reliabilityWords } from "../lib/team-words";
import { formatDue, formatWhen } from "../lib/time-words";
import { FONT } from "../theme/font-names";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "OutcomeReview">;

type Outcome = BookingTeamOutcome & {
  team?: { id: string; name: string };
  outcomeReport?: { reportedAt: string; notes?: string | null };
};

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

function iso(value: string | Date): string {
  return new Date(value).toISOString();
}

/** A titled block of words on a raised surface: the owner's note, the dispute, reliability. */
function Block({ eyebrow, children }: { eyebrow: string; children: React.ReactNode }) {
  return (
    <View style={[raisedSurface, { padding: 14, gap: 4 }]}>
      <Eyebrow>{eyebrow}</Eyebrow>
      {children}
    </View>
  );
}

const body = { fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textPrimary } as const;
const quiet = { fontFamily: FONT.sansMedium, fontSize: 13, lineHeight: 18, color: colors.textSecondary } as const;

/**
 * The Booking outcome sheet, a native form sheet: what the Pitch Owner reported for your Team,
 * what it does to its reliability, and the lime Accept (with the success haptic) or Dispute
 * with a reason, before the deadline.
 */
export function OutcomeReviewScreen({ route, navigation }: Props) {
  const { outcomeId } = route.params;
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [disputing, setDisputing] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [attempted, setAttempted] = React.useState(false);
  const reasonRef = React.useRef<InputRef>(null);

  const outcomeQuery = useQuery<Outcome>({
    queryKey: queryKeys.teamOutcome(outcomeId),
    queryFn: () => api.getTeamOutcome(outcomeId),
  });
  const outcome = outcomeQuery.data;
  const reliabilityQuery = useQuery({
    queryKey: queryKeys.teamReliability(outcome?.teamId ?? ""),
    queryFn: () => api.getTeamReliability(outcome!.teamId),
    enabled: Boolean(outcome?.teamId),
  });

  const settle = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.teamOutcome(outcomeId) }),
      outcome ? queryClient.invalidateQueries({ queryKey: queryKeys.teamReliability(outcome.teamId) }) : null,
      queryClient.invalidateQueries({ queryKey: queryKeys.actionQueue }),
    ]);
  const announceFailure = (title: string, err: unknown) => {
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(`${title}. ${errorText(err)}`, { queue: true });
  };
  const accept = useMutation({
    mutationFn: () => api.acceptTeamOutcome(outcomeId),
    onSuccess: () => {
      haptics.success();
      navigation.goBack();
    },
    onError: (err) => announceFailure("Couldn't accept the outcome", err),
    onSettled: settle,
  });
  const dispute = useMutation({
    mutationFn: (input: { reason: string }) => api.disputeTeamOutcome(outcomeId, input),
    onSuccess: () => setDisputing(false),
    onError: (err) => announceFailure("Couldn't send the dispute", err),
    onSettled: settle,
  });
  const busy = accept.isPending || dispute.isPending;
  const failure = accept.isError ? accept.error : dispute.isError ? dispute.error : null;

  const sheet = (children: React.ReactNode) => (
    <ScrollView
      className="bg-background"
      keyboardShouldPersistTaps="handled"
      // iOS: the reason field and the buttons under it stay above the keyboard.
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 16 }}
    >
      {children}
    </ScrollView>
  );

  if (outcomeQuery.isPending) return sheet(<ScreenState state="loading" />);
  if (outcomeQuery.isError || !outcome) {
    return sheet(<ScreenState state="error" onRetry={() => void outcomeQuery.refetch()} />);
  }

  const now = new Date();
  const words = outcomeWords(outcome.type);
  const status = outcomeStatus(outcome.state);
  const due = formatDue(iso(outcome.responseDeadline), now);
  const canAnswer = outcome.state === "PENDING_RESPONSE" && !due.passed;
  const trust = reliabilityWords(reliabilityQuery.data);

  // Problems appear after the first submit, then update as the Player types.
  const checked = checkDispute(reason);
  const problems = attempted && !checked.ok ? checked.problems : [];
  const sendDispute = () => {
    setAttempted(true);
    if (!checked.ok) {
      reasonRef.current?.focus();
      if (Platform.OS !== "web") {
        AccessibilityInfo.announceForAccessibilityWithOptions(problemCountAnnouncement(checked.problems.length), { queue: true });
      }
      return;
    }
    dispute.mutate(checked.input);
  };
  const reasonError = problemFor(problems, "reason");

  return sheet(
    <>
      <View style={{ gap: 8 }}>
        <Eyebrow>{outcome.team ? `Booking outcome · ${outcome.team.name}` : "Booking outcome"}</Eyebrow>
        <KindChip kind={status.kind} word={status.label} />
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 28, lineHeight: 30, textTransform: "uppercase", color: colors.textPrimary }}>
          {words.headline}
        </Text>
        <Text style={{ ...body, color: colors.textSecondary }}>{words.effect}</Text>
        {outcome.state === "PENDING_RESPONSE" ? (
          <Text style={{ ...quiet, color: due.passed ? colors.loss : colors.textSecondary, fontVariant: ["tabular-nums"] }}>{due.text}</Text>
        ) : null}
      </View>

      {outcome.outcomeReport?.notes ? (
        <Block eyebrow={`The Pitch Owner's note · ${formatWhen(iso(outcome.outcomeReport.reportedAt), now)}`}>
          <Text style={body}>{outcome.outcomeReport.notes}</Text>
        </Block>
      ) : null}

      <Block eyebrow="Your Team's reliability now">
        <Text style={{ fontFamily: FONT.heading, fontSize: 24, color: colors.textPrimary }}>{trust.headline}</Text>
        <Text style={{ ...quiet, fontVariant: ["tabular-nums"] }}>{trust.detail}</Text>
      </Block>

      {outcome.dispute ? (
        <Block eyebrow={`Your dispute · ${formatWhen(iso(outcome.dispute.createdAt), now)}`}>
          <Text style={body}>{outcome.dispute.reason}</Text>
          {outcome.dispute.resolutionNotes ? (
            <>
              <View style={{ height: 8 }} />
              <Eyebrow>The Admin's decision</Eyebrow>
              <Text style={body}>{outcome.dispute.resolutionNotes}</Text>
            </>
          ) : (
            <Text style={quiet}>An Admin is reviewing it.</Text>
          )}
        </Block>
      ) : null}

      <ApiProblem
        title={failure ? (accept.isError ? "Couldn't accept the outcome" : "Couldn't send the dispute") : undefined}
        message={failure ? errorText(failure) : undefined}
      />

      {canAnswer && !disputing ? (
        <View style={{ gap: 8 }}>
          <Button variant="lime" label="Accept" icon={CircleCheck} haptic="none" busy={accept.isPending} disabled={busy} onPress={() => accept.mutate()} />
          <Button variant="outline" label="Dispute" icon={Flag} disabled={busy} onPress={() => setDisputing(true)} />
        </View>
      ) : null}

      {canAnswer && disputing ? (
        <View style={{ gap: 14 }}>
          <FormField label="What happened?" nativeID="outcome-reason" description="An Admin reads this and decides the outcome." error={reasonError}>
            <Textarea
              ref={reasonRef}
              value={reason}
              onChangeText={setReason}
              aria-labelledby="outcome-reason"
              accessibilityLabel="What happened?"
              aria-invalid={Boolean(reasonError)}
              className={reasonError ? "border-destructive" : undefined}
              maxLength={500}
            />
          </FormField>
          <View style={{ gap: 8 }}>
            <Button variant="outline" label="Send the dispute" icon={Flag} busy={dispute.isPending} disabled={busy} onPress={sendDispute} />
            <Button variant="plain" label="Not now" disabled={busy} onPress={() => setDisputing(false)} />
          </View>
        </View>
      ) : null}
    </>,
  );
}
