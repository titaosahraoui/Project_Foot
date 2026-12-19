import { FormField, type InputRef } from "@/components/forms";
import { ScreenState, StatusBadge } from "@/components/screen";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import type { BookingTeamOutcome } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View } from "react-native";
import { api } from "../lib/api";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { checkDispute } from "../lib/match-forms";
import { queryKeys } from "../lib/query-keys";
import { outcomeStatus, outcomeWords } from "../lib/status-words";
import { reliabilityWords } from "../lib/team-words";
import { formatDue, formatWhen } from "../lib/time-words";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "OutcomeReview">;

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

/**
 * A Booking outcome for the Captain to review: what the Pitch Owner reported, what it does to
 * the Team's reliability, and Accept, or Dispute with a reason, before the deadline.
 */
export function OutcomeReviewScreen({ route }: Props) {
  const { outcomeId } = route.params;
  const queryClient = useQueryClient();
  const [disputing, setDisputing] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [attempted, setAttempted] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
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
  const accept = useMutation({ mutationFn: () => api.acceptTeamOutcome(outcomeId), onSettled: settle });
  const dispute = useMutation({
    mutationFn: (input: { reason: string }) => api.disputeTeamOutcome(outcomeId, input),
    onSuccess: () => setDisputing(false),
    onSettled: settle,
  });
  const busy = accept.isPending || dispute.isPending;
  const failure = accept.isError ? accept.error : dispute.isError ? dispute.error : null;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([outcomeQuery.refetch(), outcome ? reliabilityQuery.refetch() : null]);
    } finally {
      setRefreshing(false);
    }
  };

  if (outcomeQuery.isPending) {
    return (
      <View className="bg-transparent flex-1 px-4 py-6">
        <ScreenState state="loading" />
      </View>
    );
  }
  if (outcomeQuery.isError || !outcome) {
    return (
      <View className="bg-transparent flex-1 px-4 py-6">
        <ScreenState state="error" onRetry={() => void outcomeQuery.refetch()} />
      </View>
    );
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
        AccessibilityInfo.announceForAccessibilityWithOptions(problemCountAnnouncement(checked.problems.length), {
          queue: true,
        });
      }
      return;
    }
    dispute.mutate(checked.input);
  };
  const reasonError = problemFor(problems, "reason");

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <ScrollView
        className="bg-transparent flex-1"
        contentContainerClassName="gap-6 px-4 pb-10 pt-4"
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />
        }
      >
        <View className="gap-2">
          <StatusBadge kind={status.kind} label={status.label} />
          <Text accessibilityRole="header" className="font-sans-semibold text-foreground text-xl">
            {words.headline}
          </Text>
          <Text className="text-text-secondary text-base">{words.effect}</Text>
          {outcome.state === "PENDING_RESPONSE" ? (
            <Text className={due.passed ? "text-destructive text-sm tabular-nums" : "text-text-secondary text-sm tabular-nums"}>
              {due.text}
            </Text>
          ) : null}
        </View>

        {outcome.outcomeReport?.notes ? (
          <Card className="py-4">
            <CardContent className="gap-1 px-4">
              <Text className="text-muted-foreground text-sm">
                The Pitch Owner's note, {formatWhen(iso(outcome.outcomeReport.reportedAt), now)}
              </Text>
              <Text className="text-foreground text-base">{outcome.outcomeReport.notes}</Text>
            </CardContent>
          </Card>
        ) : null}

        <View className="gap-1">
          <Text className="text-muted-foreground text-sm">Your Team's reliability now</Text>
          <Text className="font-sans-medium text-foreground text-base">{trust.headline}</Text>
          <Text className="text-text-secondary text-sm tabular-nums">{trust.detail}</Text>
        </View>

        {outcome.dispute ? (
          <Card className="py-4">
            <CardContent className="gap-2 px-4">
              <Text className="text-muted-foreground text-sm">
                Your dispute, {formatWhen(iso(outcome.dispute.createdAt), now)}
              </Text>
              <Text className="text-foreground text-base">{outcome.dispute.reason}</Text>
              {outcome.dispute.resolutionNotes ? (
                <>
                  <Text className="text-muted-foreground pt-2 text-sm">The Admin's decision</Text>
                  <Text className="text-foreground text-base">{outcome.dispute.resolutionNotes}</Text>
                </>
              ) : (
                <Text className="text-text-secondary text-sm">An Admin is reviewing it.</Text>
              )}
            </CardContent>
          </Card>
        ) : null}

        <View accessibilityLiveRegion="polite" collapsable={false}>
          {failure ? (
            <Alert variant="destructive" icon={CircleAlert}>
              <AlertTitle>{accept.isError ? "Couldn't accept the outcome" : "Couldn't send the dispute"}</AlertTitle>
              <AlertDescription>{errorText(failure)}</AlertDescription>
            </Alert>
          ) : null}
        </View>

        {canAnswer && !disputing ? (
          <View className="gap-2">
            <Button className="h-auto min-h-12 w-full" disabled={busy} onPress={() => accept.mutate()}>
              <Text>{accept.isPending ? "Accepting…" : "Accept"}</Text>
            </Button>
            <Button variant="outline" className="h-auto min-h-12 w-full" disabled={busy} onPress={() => setDisputing(true)}>
              <Text>Dispute</Text>
            </Button>
          </View>
        ) : null}

        {canAnswer && disputing ? (
          <View className="gap-4">
            <FormField
              label="What happened?"
              nativeID="outcome-reason"
              description="An Admin reads this and decides the outcome."
              error={reasonError}
            >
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
            <View className="gap-2">
              <Button className="h-auto min-h-12 w-full" disabled={busy} onPress={sendDispute}>
                <Text>{dispute.isPending ? "Sending…" : "Send the dispute"}</Text>
              </Button>
              <Button variant="ghost" className="h-auto min-h-12 w-full" disabled={busy} onPress={() => setDisputing(false)}>
                <Text>Not now</Text>
              </Button>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
