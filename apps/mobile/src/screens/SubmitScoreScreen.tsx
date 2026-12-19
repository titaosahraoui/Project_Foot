import { ScreenState } from "@/components/screen";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScoreStepper, useMatch } from "../components/match";
import { api } from "../lib/api";
import { useIdempotencyKey } from "../lib/idempotency";
import { checkScore } from "../lib/match-forms";
import { queryKeys } from "../lib/query-keys";
import { formatWhenRange } from "../lib/time-words";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "SubmitScore">;

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

/**
 * The score sheet: one stepper per Team, in the header's order, then Submit the score. The
 * others' scores aren't shown here or after, until the window closes.
 */
export function SubmitScoreScreen({ route, navigation }: Props) {
  const { matchId } = route.params;
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  // A retry is the same intent and keeps its key, so the score is never sent twice.
  const { idempotencyKey } = useIdempotencyKey();
  const [home, setHome] = React.useState(0);
  const [away, setAway] = React.useState(0);
  const matchQuery = useMatch(matchId);
  const match = matchQuery.data;

  const submit = useMutation({
    mutationFn: (input: { homeScore: number; awayScore: number }) =>
      api.submitMatchResult(matchId, input, idempotencyKey),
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
          `Couldn't submit the score. ${errorText(err)}`,
          { queue: true },
        );
      }
    },
  });

  if (matchQuery.isPending) {
    return (
      <View className="bg-transparent px-4 py-6">
        <ScreenState state="loading" />
      </View>
    );
  }
  if (matchQuery.isError || !match) {
    return (
      <View className="bg-transparent px-4 py-6">
        <ScreenState state="error" onRetry={() => void matchQuery.refetch()} />
      </View>
    );
  }

  const send = () => {
    const checked = checkScore({ home, away });
    if (checked.ok) submit.mutate(checked.input);
  };

  return (
    <ScrollView
      className="bg-transparent"
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) }}
    >
      <View className="gap-5 px-4 pt-6">
        <View className="gap-1">
          <Text accessibilityRole="header" className="font-sans-semibold text-foreground text-xl">
            Submit the score
          </Text>
          <Text className="text-text-secondary text-sm tabular-nums">
            {match.homeTeam.name} v {match.awayTeam.name} ·{" "}
            {formatWhenRange(match.startAt, match.endAt, new Date())}
          </Text>
        </View>

        <View accessibilityLiveRegion="polite" collapsable={false}>
          {submit.isError ? (
            <Alert variant="destructive" icon={CircleAlert}>
              <AlertTitle>Couldn't submit the score</AlertTitle>
              <AlertDescription>{errorText(submit.error)}</AlertDescription>
            </Alert>
          ) : null}
        </View>

        <ScoreStepper team={match.homeTeam.name} value={home} onChange={setHome} />
        <ScoreStepper team={match.awayTeam.name} value={away} onChange={setAway} />

        <Text className="text-text-secondary text-sm">
          The other Captain and the Pitch Owner submit theirs too. You see the score once two of you
          agree.
        </Text>

        <View className="gap-2 pt-2">
          <Button className="h-auto min-h-12 w-full" disabled={submit.isPending} onPress={send}>
            <Text>{submit.isPending ? "Submitting…" : "Submit the score"}</Text>
          </Button>
          <Button
            variant="ghost"
            className="h-auto min-h-12 w-full"
            disabled={submit.isPending}
            onPress={() => navigation.goBack()}
          >
            <Text>Not now</Text>
          </Button>
        </View>
      </View>
    </ScrollView>
  );
}
