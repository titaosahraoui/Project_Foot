import { ApiProblem } from "@/components/auth";
import { ScreenState } from "@/components/screen";
import { Button, Eyebrow, haptics, raisedSurface } from "@/components/stadium";
import type { SubmitMatchResultInput } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PenLine } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScoreField, useMatch } from "../components/match";
import { api } from "../lib/api";
import { useIdempotencyKey } from "../lib/idempotency";
import { problemFor, type FieldProblem } from "../lib/form-problems";
import { checkScore, needsShootout } from "../lib/match-forms";
import { matchTournamentWords, shootoutWords } from "../lib/match-page";
import { scoreReadBack } from "../lib/match-scoreboard";
import { queryKeys } from "../lib/query-keys";
import { useNow } from "../lib/use-now";
import { formatWhenRange } from "../lib/time-words";
import { FONT } from "../theme/font-names";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "SubmitScore">;

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

/**
 * The score sheet, a native form sheet: both crests with a big score under each, typed on the
 * number pad or changed with − and +, then the read-back ("Atlas Hydra FC win 3–1") before the
 * lime Submit the score, which gives the success haptic when sent. The others' scores aren't
 * shown here or after, until the window closes. A Captain sees it for a tournament match only when
 * the Pitch Owner forgot the score; a level knockout match then also takes its penalties.
 */
export function SubmitScoreScreen({ route, navigation }: Props) {
  const { matchId } = route.params;
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  // A retry is the same intent and keeps its key, so the score is never sent twice.
  const { idempotencyKey } = useIdempotencyKey();
  const now = useNow();
  const [home, setHome] = React.useState(0);
  const [away, setAway] = React.useState(0);
  const [penalties, setPenalties] = React.useState({ home: 0, away: 0 });
  const [problems, setProblems] = React.useState<FieldProblem[]>([]);
  const matchQuery = useMatch(matchId);
  const match = matchQuery.data;

  const submit = useMutation({
    mutationFn: (input: SubmitMatchResultInput) => api.submitMatchResult(matchId, input, idempotencyKey),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.match(matchId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.matchResult(matchId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.actionQueue }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myMatches() }),
      ]),
    onSuccess: () => {
      haptics.success();
      navigation.goBack();
    },
    onError: (err) => {
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions(`Couldn't submit the score. ${errorText(err)}`, { queue: true });
      }
    },
  });

  if (matchQuery.isPending) {
    return (
      <View className="bg-background" style={{ padding: 20 }}>
        <ScreenState state="loading" />
      </View>
    );
  }
  if (matchQuery.isError || !match) {
    return (
      <View className="bg-background" style={{ padding: 20 }}>
        <ScreenState state="error" onRetry={() => void matchQuery.refetch()} />
      </View>
    );
  }

  const { homeTeam, awayTeam, tournament } = match;
  const shootout = needsShootout(tournament, { home, away }) ? penalties : undefined;
  const score = scoreReadBack({ home: homeTeam.name, away: awayTeam.name, homeScore: home, awayScore: away });
  const readBack =
    shootout && shootout.home !== shootout.away
      ? `${score}. ${shootoutWords({ homeScore: shootout.home, awayScore: shootout.away }, homeTeam.name, awayTeam.name)}`
      : score;
  const send = () => {
    if (submit.isPending) return;
    const checked = checkScore({ home, away, shootout });
    setProblems(checked.ok ? [] : checked.problems);
    if (checked.ok) return submit.mutate(checked.input);
    const problem = problemFor(checked.problems, "shootout");
    if (problem && Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(problem, { queue: true });
  };
  // Goes away once the penalties have a winner, or the match no longer needs them.
  const shootoutError = shootout?.home === shootout?.away ? problemFor(problems, "shootout") : undefined;

  return (
    <ScrollView
      className="bg-background"
      keyboardShouldPersistTaps="handled"
      // iOS: the score fields and the button stay above the number pad.
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 18 }}
    >
      <View accessible accessibilityRole="header" accessibilityLabel={`Submit the score, ${match.homeTeam.name} versus ${match.awayTeam.name}`} style={{ gap: 2 }}>
        <Eyebrow>Submit the score</Eyebrow>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
          {formatWhenRange(match.startAt, match.endAt, now)} · {match.pitch.name}
        </Text>
        {tournament ? (
          <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary }}>{matchTournamentWords(tournament)}</Text>
        ) : null}
      </View>

      <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
        <ScoreField team={match.homeTeam} value={home} onChange={setHome} />
        <ScoreField team={match.awayTeam} value={away} onChange={setAway} />
      </View>

      {shootout ? (
        <View style={{ gap: 12 }}>
          <Eyebrow>Penalties</Eyebrow>
          <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
            <ScoreField of="penalties" team={homeTeam} value={penalties.home} onChange={(value) => setPenalties({ ...penalties, home: value })} />
            <ScoreField of="penalties" team={awayTeam} value={penalties.away} onChange={(value) => setPenalties({ ...penalties, away: value })} />
          </View>
          {/* Always there: Android only reads out what changes in a live region it knows. */}
          <View accessibilityLiveRegion="polite" collapsable={false}>
            {shootoutError ? (
              <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.loss, textAlign: "center" }}>{shootoutError}</Text>
            ) : null}
          </View>
        </View>
      ) : null}

      <View
        accessible
        accessibilityLiveRegion="polite"
        collapsable={false}
        accessibilityLabel={`You're submitting: ${readBack}`}
        style={[raisedSurface, { padding: 14, gap: 2, alignItems: "center" }]}
      >
        <Eyebrow>You're submitting</Eyebrow>
        <Text style={{ fontFamily: FONT.heading, fontSize: 24, lineHeight: 28, textTransform: "uppercase", color: colors.textPrimary, textAlign: "center" }}>
          {readBack}
        </Text>
      </View>

      <ApiProblem title={submit.isError ? "Couldn't submit the score" : undefined} message={submit.isError ? errorText(submit.error) : undefined} />

      <Text style={{ fontFamily: FONT.sans, fontSize: 13, lineHeight: 18, color: colors.textSecondary }}>
        {tournament
          ? "The other Captain gives the score too. It counts once you both give the same one."
          : "The other Captain and the Pitch Owner submit theirs too. You see the score once two of you agree."}
      </Text>

      <View style={{ gap: 8 }}>
        <Button variant="lime" label="Submit the score" icon={PenLine} haptic="none" busy={submit.isPending} onPress={send} />
        <Button variant="plain" label="Not now" disabled={submit.isPending} onPress={() => navigation.goBack()} />
      </View>
    </ScrollView>
  );
}
