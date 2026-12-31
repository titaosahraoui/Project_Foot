import { ApiProblem } from "@/components/auth";
import { FormField } from "@/components/forms";
import { ScreenState } from "@/components/screen";
import { Button, Crest, Eyebrow, raisedSurface } from "@/components/stadium";
import { Textarea } from "@/components/ui/textarea";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Flag } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMatch, useMatchResult } from "../components/match";
import { api } from "../lib/api";
import { problemFor, type FieldProblem } from "../lib/form-problems";
import { checkDispute } from "../lib/match-forms";
import { shootoutWords } from "../lib/match-page";
import { queryKeys } from "../lib/query-keys";
import { FONT } from "../theme/font-names";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "DisputeScore">;

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

/**
 * The dispute sheet, a native form sheet: the score the others agreed on, or the Pitch Owner's in a
 * tournament, between both crests, then what happened, for an Admin to review. Dispute is never lime.
 */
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
        AccessibilityInfo.announceForAccessibilityWithOptions(`Couldn't dispute the score. ${errorText(err)}`, { queue: true });
      }
    },
  });

  if (matchQuery.isPending || resultQuery.isPending) {
    return (
      <View className="bg-background" style={{ padding: 20 }}>
        <ScreenState state="loading" />
      </View>
    );
  }
  if (matchQuery.isError || resultQuery.isError || !match) {
    return (
      <View className="bg-background" style={{ padding: 20 }}>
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
    if (dispute.isPending) return;
    const checked = checkDispute(reason);
    if (!checked.ok) {
      setProblems(checked.problems);
      return;
    }
    setProblems([]);
    dispute.mutate(checked.input);
  };
  const reasonError = problemFor(problems, "reason");
  const whose = match.tournament ? "The Pitch Owner entered" : "The others agreed on";
  const { shootout } = resultQuery.data;
  const penalties = shootout ? shootoutWords(shootout, match.homeTeam.name, match.awayTeam.name) : null;

  return (
    <ScrollView
      className="bg-background"
      keyboardShouldPersistTaps="handled"
      // iOS: the reason field and the buttons under it stay above the keyboard.
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 18 }}
    >
      <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 28, textTransform: "uppercase", color: colors.textPrimary }}>
        Dispute the score
      </Text>

      {window ? (
        <View
          accessible
          accessibilityLabel={[`${whose} ${match.homeTeam.name} ${window.proposedHomeScore}`, `${match.awayTeam.name} ${window.proposedAwayScore}`, penalties]
            .filter(Boolean)
            .join(", ")}
          style={[raisedSurface, { padding: 16, gap: 10, alignItems: "center" }]}
        >
          <Eyebrow>{whose}</Eyebrow>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <Crest teamId={match.homeTeam.id} name={match.homeTeam.name} size={40} />
            <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 44, lineHeight: 46, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
              {window.proposedHomeScore}–{window.proposedAwayScore}
            </Text>
            <Crest teamId={match.awayTeam.id} name={match.awayTeam.name} size={40} />
          </View>
          <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary, textAlign: "center" }}>
            {match.homeTeam.name} v {match.awayTeam.name}
          </Text>
          {penalties ? (
            <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary, textAlign: "center" }}>{penalties}</Text>
          ) : null}
        </View>
      ) : null}

      <ApiProblem title={dispute.isError ? "Couldn't dispute the score" : undefined} message={dispute.isError ? errorText(dispute.error) : undefined} />

      <FormField label="What happened?" nativeID="dispute-reason" description="An Admin reads this and decides the score." error={reasonError}>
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

      <View style={{ gap: 8 }}>
        <Button variant="outline" label="Dispute the score" icon={Flag} busy={dispute.isPending} onPress={send} />
        <Button variant="plain" label="Not now" disabled={dispute.isPending} onPress={() => navigation.goBack()} />
      </View>
    </ScrollView>
  );
}
