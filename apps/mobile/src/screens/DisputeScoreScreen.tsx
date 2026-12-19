import { FormField } from "@/components/forms";
import { ScreenState } from "@/components/screen";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMatch, useMatchResult } from "../components/match";
import { api } from "../lib/api";
import { problemFor, type FieldProblem } from "../lib/form-problems";
import { checkDispute } from "../lib/match-forms";
import { scoreWords } from "../lib/match-page";
import { queryKeys } from "../lib/query-keys";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "DisputeScore">;

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

/** Dispute the agreed score: the score at the top, then what happened, for an Admin to review. */
export function DisputeScoreScreen({ route, navigation }: Props) {
  const { matchId } = route.params;
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [reason, setReason] = React.useState("");
  const [problems, setProblems] = React.useState<FieldProblem[]>([]);
  const matchQuery = useMatch(matchId);
  const resultQuery = useMatchResult(matchId);
  const match = matchQuery.data;
  const window = resultQuery.data?.consensusWindow;

  const dispute = useMutation({
    mutationFn: (input: { reason: string }) => api.disputeMatchResult(matchId, input),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.match(matchId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.matchResult(matchId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.actionQueue }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myMatches() }),
      ]),
    onSuccess: () => navigation.goBack(),
    onError: (err) => {
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions(
          `Couldn't dispute the score. ${errorText(err)}`,
          { queue: true },
        );
      }
    },
  });

  if (matchQuery.isPending || resultQuery.isPending) {
    return (
      <View className="bg-transparent px-4 py-6">
        <ScreenState state="loading" />
      </View>
    );
  }
  if (matchQuery.isError || resultQuery.isError || !match) {
    return (
      <View className="bg-transparent px-4 py-6">
        <ScreenState
          state="error"
          onRetry={() => {
            void matchQuery.refetch();
            void resultQuery.refetch();
          }}
        />
      </View>
    );
  }

  const send = () => {
    const checked = checkDispute(reason);
    if (!checked.ok) {
      setProblems(checked.problems);
      return;
    }
    setProblems([]);
    dispute.mutate(checked.input);
  };
  const reasonError = problemFor(problems, "reason");

  return (
    <ScrollView
      className="bg-transparent"
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) }}
    >
      <View className="gap-5 px-4 pt-6">
        <View className="gap-1">
          <Text accessibilityRole="header" className="font-sans-semibold text-foreground text-xl">
            Dispute the score
          </Text>
          {window ? (
            <Text className="text-foreground text-base tabular-nums">
              The others agreed on {match.homeTeam.name}{" "}
              {scoreWords(window.proposedHomeScore, window.proposedAwayScore)} {match.awayTeam.name}
              .
            </Text>
          ) : null}
        </View>

        <View accessibilityLiveRegion="polite" collapsable={false}>
          {dispute.isError ? (
            <Alert variant="destructive" icon={CircleAlert}>
              <AlertTitle>Couldn't dispute the score</AlertTitle>
              <AlertDescription>{errorText(dispute.error)}</AlertDescription>
            </Alert>
          ) : null}
        </View>

        <FormField
          label="What happened?"
          nativeID="dispute-reason"
          description="An Admin reads this and decides the score."
          error={reasonError}
        >
          <Textarea
            value={reason}
            onChangeText={setReason}
            aria-labelledby="dispute-reason"
            accessibilityLabel="What happened?"
            aria-invalid={Boolean(reasonError)}
            className={reasonError ? "border-destructive" : undefined}
            maxLength={500}
          />
        </FormField>

        <View className="gap-2 pt-2">
          <Button className="h-auto min-h-12 w-full" disabled={dispute.isPending} onPress={send}>
            <Text>{dispute.isPending ? "Sending…" : "Dispute the score"}</Text>
          </Button>
          <Button
            variant="ghost"
            className="h-auto min-h-12 w-full"
            disabled={dispute.isPending}
            onPress={() => navigation.goBack()}
          >
            <Text>Not now</Text>
          </Button>
        </View>
      </View>
    </ScrollView>
  );
}
