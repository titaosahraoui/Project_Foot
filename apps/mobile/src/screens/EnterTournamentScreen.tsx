import { ApiProblem } from "@/components/auth";
import { ScreenState } from "@/components/screen";
import { Button, Crest, haptics, Panel, PressBounce } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChosenMark } from "../components/booking";
import { DateList, refreshTournament, useTournament } from "../components/tournament";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { useIdempotencyKey } from "../lib/idempotency";
import { noteWaitStarted } from "../lib/player-activity";
import { queryKeys } from "../lib/query-keys";
import { teamsCaptainedBy } from "../lib/team-summary";
import { collectsWords, entryFeeWords, possibleDates, teamsThatCanAsk } from "../lib/tournaments";
import { useNow } from "../lib/use-now";
import type { SharedPagesParamList } from "../navigation";
import { FONT } from "../theme/font-names";

type Props = NativeStackScreenProps<SharedPagesParamList, "EnterTournament">;

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

function announce(message: string) {
  if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
}

function Line({ children }: { children: string }) {
  return <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>{children}</Text>;
}

/**
 * Ask to enter: every date the Team could play with what it already plays then, and what the Entry
 * Fee is, before the lime button. It can only be sent once that has loaded.
 */
export function EnterTournamentScreen({ route, navigation }: Props) {
  const { tournamentId } = route.params;
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { idempotencyKey, resetKey } = useIdempotencyKey();
  const [chosenId, setChosenId] = React.useState<string>();

  const { data: tournament, ...tournamentQuery } = useTournament(tournamentId);
  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const now = useNow(tournament?.closesAt);

  const send = useMutation({
    mutationFn: (teamId: string) => api.askToEnterTournament(tournamentId, teamId, idempotencyKey),
    onSuccess: () => {
      haptics.success();
      announce("The Host has your request");
      noteWaitStarted();
      refreshTournament(queryClient, tournamentId);
      navigation.goBack();
    },
    onError: (err) => announce(`Couldn't ask to enter. ${errorText(err)}`),
  });

  const captained = teamsCaptainedBy(teamsQuery.data ?? [], user?.id);
  const teams = tournament ? teamsThatCanAsk(tournament, captained, now) : [];
  // Once asked, the Team stays on the sheet while it closes.
  const askedId = send.isSuccess ? send.variables : undefined;
  const team = captained.find(({ id }) => id === askedId) ?? teams.find(({ id }) => id === chosenId) ?? teams[0];

  const checkQuery = useQuery({
    queryKey: queryKeys.tournamentEntryCheck(tournamentId, team?.id ?? ""),
    queryFn: () => api.checkTournamentEntry(tournamentId, team!.id),
    enabled: team !== undefined,
    // Its matches may have changed since the sheet was last open.
    gcTime: 0,
  });
  const check = checkQuery.data;

  const choose = (teamId: string) => {
    setChosenId(teamId);
    send.reset();
    resetKey();
  };

  const body = () => {
    if (!tournament || !teamsQuery.data) {
      if (tournamentQuery.isError || teamsQuery.isError) {
        return <ScreenState state="error" onRetry={() => void Promise.all([tournamentQuery.refetch(), teamsQuery.refetch()])} />;
      }
      return <ScreenState state="loading" />;
    }
    if (!team) return <ScreenState state="empty" message="None of your Teams can ask to enter now." />;
    const isFull = tournament.teams.length >= tournament.places;
    return (
      <>
        {teams.length > 1 ? (
          <View role="radiogroup" accessibilityLabel="Team to enter" style={{ gap: 8 }}>
            {teams.map(({ id, name }) => {
              const isChosen = id === team.id;
              return (
                <PressBounce
                  key={id}
                  role="radio"
                  accessibilityLabel={name}
                  accessibilityState={{ checked: isChosen, disabled: send.isPending }}
                  disabled={send.isPending}
                  onPress={() => choose(id)}
                  scaleTo={0.98}
                  style={{
                    minHeight: 56,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    padding: 12,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: isChosen ? colors.textPrimary : colors.borderDefault,
                  }}
                >
                  <Crest teamId={id} name={name} size={28} />
                  <Text style={{ flex: 1, fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>{name}</Text>
                  {isChosen ? <ChosenMark /> : null}
                </PressBounce>
              );
            })}
          </View>
        ) : null}

        {checkQuery.isError ? (
          <ScreenState state="error" onRetry={() => void checkQuery.refetch()} />
        ) : !check ? (
          <ScreenState state="loading" />
        ) : (
          <>
            <View style={{ gap: 8 }}>
              <Text
                accessibilityRole="header"
                style={{ fontFamily: FONT.heading, fontSize: 22, letterSpacing: 0.4, textTransform: "uppercase", color: colors.textPrimary }}
              >
                {`Every date ${team.name} could play`}
              </Text>
              <Line>
                {check.matches.length > 0
                  ? "Your Team already has a match on some of them. You can still ask, but a Team can't play two matches at once."
                  : "Your Team has no other match on these dates."}
              </Line>
              <Panel style={{ paddingVertical: 6 }}>
                <DateList dates={possibleDates(check.schedule, check.matches)} />
              </Panel>
            </View>
            <Line>
              {tournament.entryFeeAmountMinor > 0
                ? `The Entry Fee is ${entryFeeWords(tournament.entryFeeAmountMinor)} for each Team. ${collectsWords(tournament)}`
                : `It's free to enter. ${collectsWords(tournament)}`}
            </Line>
            {isFull ? <Line>Every place is taken for now. The Host can only accept your Team if another one leaves.</Line> : null}
            {check.overlapping ? (
              <ApiProblem
                title={`${team.name} can't enter`}
                message={`It's already in ${check.overlapping.name}, which has dates in common.`}
              />
            ) : (
              <>
                <ApiProblem title={send.isError ? "Couldn't ask to enter" : undefined} message={send.isError ? errorText(send.error) : undefined} />
                <Button variant="lime" label="Ask to enter" haptic="none" busy={send.isPending} disabled={send.isSuccess} onPress={() => send.mutate(team.id)} />
              </>
            )}
          </>
        )}
      </>
    );
  };

  return (
    <ScrollView
      className="bg-background"
      contentContainerStyle={{ padding: 20, paddingTop: 28, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 20 }}
    >
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 34, lineHeight: 38, textTransform: "uppercase", color: colors.textPrimary }}>
          Ask to enter
        </Text>
        {tournament ? <Line>{`${tournament.name}. The Host answers before the draw.`}</Line> : null}
      </View>
      {body()}
      <Button variant="plain" label="Not now" onPress={() => navigation.goBack()} />
    </ScrollView>
  );
}
