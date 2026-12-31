import { ApiProblem } from "@/components/auth";
import { ConfirmDialog, ScreenState } from "@/components/screen";
import { Button, Dock, Entrance, Panel } from "@/components/stadium";
import type { PlayerEntry, TournamentMatch, TournamentStatus } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AccessibilityInfo, Platform, RefreshControl, ScrollView, Text, View } from "react-native";
import { SectionHeading } from "../components/home";
import {
  DateList,
  EntryPanel,
  GroupTable,
  refreshTournament,
  TeamRow,
  TournamentFacts,
  TournamentHero,
  TournamentMatchRow,
  useTournament,
} from "../components/tournament";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { useIdempotencyKey } from "../lib/idempotency";
import { queryKeys } from "../lib/query-keys";
import { teamsCaptainedBy } from "../lib/team-summary";
import { knockoutRounds, matchesByDay, matchView, phaseOf, possibleDates, teamsThatCanAsk, withdrawWords } from "../lib/tournaments";
import { useNow } from "../lib/use-now";
import type { SharedPagesParamList } from "../navigation";
import { FONT } from "../theme/font-names";

type Props = NativeStackScreenProps<SharedPagesParamList, "Tournament">;

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

function Caption({ children }: { children: string }) {
  return <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>{children}</Text>;
}

/** Matches on one raised panel, under their evening or their round. */
function MatchList({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary }}>
        {title}
      </Text>
      <Panel style={{ padding: 0, gap: 0, overflow: "hidden" }}>{children}</Panel>
    </View>
  );
}

/**
 * A tournament, as every Player sees it: where it stands and who won, the Entry of the viewer's Team,
 * then the facts. Before the draw come every possible date and the Teams; after it the groups, the
 * knockout and the group matches by evening. Only a Captain has buttons: the lime Ask to enter,
 * docked, and Withdraw with their Team's Entry.
 */
export function TournamentScreen({ route, navigation }: Props) {
  const { tournamentId } = route.params;
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = React.useState(false);
  const { idempotencyKey, resetKey } = useIdempotencyKey();

  const tournamentQuery = useTournament(tournamentId);
  const tournament = tournamentQuery.data;
  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  // Ask to enter goes at the very moment entries close.
  const now = useNow(tournament?.closesAt);
  // The Entry to withdraw, and where the tournament stood when the dialog said what that costs.
  const [asking, setAsking] = React.useState<{ entry: PlayerEntry; teamName: string; cost: string; status: TournamentStatus } | null>(null);

  const withdraw = useMutation({
    mutationFn: async ({ entry, status }: { entry: PlayerEntry; status: TournamentStatus }) => {
      const latest = await queryClient.fetchQuery({
        queryKey: queryKeys.tournament(tournamentId),
        queryFn: () => api.getPlayerTournament(tournamentId),
      });
      // The draw changes what it costs, so the Captain reads that first.
      if (latest.status !== status) throw new Error("The tournament has changed. Check what withdrawing costs now.");
      return api.withdrawTournamentEntry(tournamentId, entry.id, idempotencyKey);
    },
    onSuccess: ({ team }) => {
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions(`${team.name} has withdrawn`, { queue: true });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.teamReliability(team.id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.myMatches() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.allMatches });
      void queryClient.invalidateQueries({ queryKey: queryKeys.actionQueue });
    },
    onSettled: () => refreshTournament(queryClient, tournamentId),
    onError: (err) => {
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions(`Couldn't withdraw. ${errorText(err)}`, { queue: true });
      }
    },
  });

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([tournamentQuery.refetch(), teamsQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  if (tournamentQuery.isPending || teamsQuery.isPending) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenState state="loading" />
      </View>
    );
  }
  if (!tournament || !teamsQuery.data) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenState state="error" onRetry={() => void refresh()} />
      </View>
    );
  }

  const myTeams = teamsQuery.data;
  const myTeamIds = myTeams.map((team) => team.id);
  const captained = teamsCaptainedBy(myTeams, user?.id);
  const phase = phaseOf(tournament, now);
  const canAsk = teamsThatCanAsk(tournament, captained, now).length > 0;
  const isDrawn = tournament.groups.length > 0;
  const groupMatches = tournament.matches.filter((match) => match.stage === "GROUP");
  const pitchNames = new Map(tournament.pitches.map((pitch) => [pitch.id, pitch.name]));

  const askToWithdraw = (entry: PlayerEntry, teamName: string) => {
    resetKey();
    setAsking({ entry, teamName, status: tournament.status, cost: withdrawWords({ phase, entry, teamName }) });
  };
  const openTeam = (teamId: string) => navigation.navigate("TeamDetail", { teamId });
  const matchRow = (match: TournamentMatch, i: number, withDate: boolean) => {
    const view = matchView(match, tournament, myTeamIds, now);
    const { matchId } = match;
    return (
      <TournamentMatchRow
        key={match.id}
        view={view}
        date={withDate ? view.date : undefined}
        pitch={pitchNames.size > 1 ? pitchNames.get(match.pitchId) : undefined}
        first={i === 0}
        onPress={view.mine && matchId ? () => navigation.navigate("MatchDetail", { matchId }) : undefined}
      />
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        className="bg-transparent flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 22 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />}
      >
        <Entrance index={0}>
          <TournamentHero
            tournament={tournament}
            phase={phase}
            isWinnerMine={tournament.winner !== null && myTeamIds.includes(tournament.winner.id)}
            onOpenTeam={openTeam}
          />
        </Entrance>

        {tournament.entries.length > 0 ? (
          <Entrance index={1} style={{ gap: 14 }}>
            <ApiProblem title={withdraw.isError ? "Couldn't withdraw" : undefined} message={withdraw.isError ? errorText(withdraw.error) : undefined} />
            {tournament.entries.map((entry) => {
              const team = myTeams.find(({ id }) => id === entry.teamId);
              if (!team) return null;
              const mayWithdraw = entry.canWithdraw && captained.includes(team);
              return (
                <EntryPanel
                  key={entry.id}
                  entry={entry}
                  team={team}
                  tournament={tournament}
                  withdrawing={withdraw.isPending && withdraw.variables.entry.id === entry.id}
                  onWithdraw={mayWithdraw ? () => askToWithdraw(entry, team.name) : undefined}
                />
              );
            })}
          </Entrance>
        ) : null}

        <Entrance index={2}>
          <TournamentFacts tournament={tournament} phase={phase} now={now} />
        </Entrance>

        {isDrawn ? (
          <>
            <Entrance index={3} style={{ gap: 12 }}>
              <SectionHeading>Groups</SectionHeading>
              <Caption>The first two of each group go through.</Caption>
              {tournament.groups.map((group) => (
                <GroupTable
                  key={group.group}
                  group={group}
                  myTeamIds={myTeamIds}
                  teamsLeftIn={new Set(tournament.teams.map((team) => team.id))}
                  onOpenTeam={openTeam}
                />
              ))}
            </Entrance>
            <View style={{ gap: 12 }}>
              <SectionHeading>Knockout</SectionHeading>
              {knockoutRounds(tournament.matches).map((round) => (
                <MatchList key={round.title} title={round.title}>
                  {round.matches.map((match, i) => matchRow(match, i, true))}
                </MatchList>
              ))}
            </View>
            <View style={{ gap: 12 }}>
              <SectionHeading>Group matches</SectionHeading>
              {matchesByDay(groupMatches).map((day) => (
                <MatchList key={day.date} title={day.date}>
                  {day.matches.map((match, i) => matchRow(match, i, false))}
                </MatchList>
              ))}
            </View>
          </>
        ) : phase === "cancelled" ? null : (
          <>
            <Entrance index={3} style={{ gap: 12 }}>
              <SectionHeading>Possible dates</SectionHeading>
              <Caption>The draw decides which evenings a Team plays its group matches. The knockout is for the first two of each group.</Caption>
              <Panel style={{ paddingVertical: 6 }}>
                <DateList dates={possibleDates(tournament.matches)} />
              </Panel>
            </Entrance>
            <View style={{ gap: 12 }}>
              <SectionHeading>Teams</SectionHeading>
              <Caption>{`${tournament.teams.length} of ${tournament.places} places taken.`}</Caption>
              {tournament.teams.length > 0 ? (
                <Panel style={{ padding: 6, gap: 0 }}>
                  {tournament.teams.map((team) => {
                    const isViewer = myTeamIds.includes(team.id);
                    return (
                      <TeamRow
                        key={team.id}
                        team={team}
                        isViewer={isViewer}
                        label={isViewer ? `${team.name}, your Team` : team.name}
                        onPress={() => openTeam(team.id)}
                      />
                    );
                  })}
                </Panel>
              ) : null}
            </View>
          </>
        )}
      </ScrollView>

      <Dock>
        {canAsk ? (
          <Button
            variant="lime"
            label="Ask to enter"
            accessibilityHint="Shows every date your Team could play first"
            onPress={() => navigation.navigate("EnterTournament", { tournamentId })}
          />
        ) : null}
      </Dock>

      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => {
          if (!open) setAsking(null);
        }}
        title={`Withdraw ${asking?.teamName}?`}
        description={asking?.cost}
        confirmLabel="Withdraw"
        onConfirm={() => asking && withdraw.mutate(asking)}
      />
    </View>
  );
}
