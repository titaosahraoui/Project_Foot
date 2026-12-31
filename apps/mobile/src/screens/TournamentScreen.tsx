import { ApiProblem } from "@/components/auth";
import { ConfirmDialog, ScreenState } from "@/components/screen";
import { Button, Dock, Entrance, haptics, Panel } from "@/components/stadium";
import { tournamentActions, type PlayerEntry, type TournamentAction, type TournamentMatch, type WithdrawTournamentEntryInput } from "@footconnect/shared";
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
  HostEntries,
  HostPanel,
  refreshTournament,
  TeamRow,
  TournamentFacts,
  TournamentHero,
  TournamentMatchRow,
  useTournament,
  useTournamentEntries,
} from "../components/tournament";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { useCommandKeys, useIdempotencyKey } from "../lib/idempotency";
import { queryKeys } from "../lib/query-keys";
import { teamsCaptainedBy } from "../lib/team-summary";
import { drawWords, hostBoard, hostEntries } from "../lib/tournament-hosting";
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
 * knockout and the group matches by evening. A Captain has the lime Ask to enter, docked, and Withdraw
 * with their Team's Entry. Its Host has a section of their own until the draw: the time left, the
 * Teams that wait, every Entry Fee, and the lime Make the draw once entries have closed. After it
 * only the Entry Fees and the name are left, at the end of the page.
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
  const drawKeys = useCommandKeys();
  const [drawing, setDrawing] = React.useState(false);
  const actions: ReadonlySet<TournamentAction> = tournament && user ? tournamentActions(tournament, user.id) : new Set();
  const isHosting = actions.has("markEntryFees");
  const entriesQuery = useTournamentEntries(tournamentId, isHosting, actions.has("answerTeams"));
  // The Entry to withdraw, and where the tournament stood when the dialog said what that costs.
  const [asking, setAsking] = React.useState<({ entry: PlayerEntry; teamName: string; cost: string } & WithdrawTournamentEntryInput) | null>(null);

  const withdraw = useMutation({
    // Refused if the draw was made since, so the Captain reads the new cost first.
    mutationFn: ({ entry, status }: { entry: PlayerEntry } & WithdrawTournamentEntryInput) =>
      api.withdrawTournamentEntry(tournamentId, entry.id, { status }, idempotencyKey),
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

  const draw = useMutation({
    mutationFn: () => api.drawTournament(tournamentId, drawKeys.keyFor("draw")),
    onSuccess: () => {
      drawKeys.settle();
      haptics.success();
      if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibilityWithOptions("The draw is made. Each Team has its group.", { queue: true });
      // The Host's own Team may have its first matches now.
      void queryClient.invalidateQueries({ queryKey: queryKeys.myMatches() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.actionQueue });
    },
    onSettled: () => refreshTournament(queryClient, tournamentId),
    onError: (err) => {
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(`Couldn't make the draw. ${errorText(err)}`, { queue: true });
    },
  });

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([tournamentQuery.refetch(), teamsQuery.refetch(), isHosting && entriesQuery.refetch()]);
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
  const entries = entriesQuery.data;
  const board = isHosting && entries ? hostBoard(tournament, entries, now) : null;
  const lists = entries ? hostEntries(entries, tournament.status) : null;
  // The Host's list is read every 15 seconds, so it says first that a place is free.
  const placesTaken = lists?.accepted.length ?? tournament.teams.length;
  const pitchNames = new Map(tournament.pitches.map((pitch) => [pitch.id, pitch.name]));

  const askToWithdraw = (entry: PlayerEntry, teamName: string) => {
    resetKey();
    const status = tournament.status === "OPEN" ? "OPEN" : "DRAWN";
    setAsking({ entry, teamName, status, cost: withdrawWords({ phase, entry, teamName }) });
  };
  const openTeam = (teamId: string) => navigation.navigate("TeamDetail", { teamId });
  const openEdit = () => navigation.navigate("EditTournament", { tournamentId });
  /** Undefined while the Teams load, null when they can't. */
  const teamsOf = (list: "waiting" | "accepted" | "paidAndOut") => lists?.[list] ?? (entriesQuery.isError ? null : undefined);
  const hostList = { tournament, onRetry: () => void entriesQuery.refetch(), onOpenTeam: openTeam };
  const hasFee = tournament.entryFeeAmountMinor > 0;
  const toPayBack = (lists?.paidAndOut.length ?? 0) > 0;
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

        <ApiProblem title={draw.isError ? "Couldn't make the draw" : undefined} message={draw.isError ? errorText(draw.error) : undefined} />
        {board ? (
          <HostPanel
            board={board}
            onEdit={openEdit}
            onCancel={actions.has("cancel") ? () => navigation.navigate("TournamentReason", { tournamentId }) : undefined}
          />
        ) : null}
        {actions.has("answerTeams") ? (
          <HostEntries
            {...hostList}
            title="Teams waiting"
            caption={
              phase === "draw"
                ? "Entries have closed, so you can't accept them now. The draw declines them."
                : placesTaken >= tournament.places
                  ? "Every place is taken."
                  : "Teams that ask to enter. Accept the ones you want before entries close."
            }
            entries={teamsOf("waiting")}
            canAccept={phase === "open" && placesTaken < tournament.places}
          />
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
            {isHosting ? (
              <HostEntries
                {...hostList}
                title="Teams"
                caption={`${placesTaken} of ${tournament.places} places taken.${hasFee ? " Mark each Entry Fee once the Team has paid you." : ""}`}
                entries={teamsOf("accepted")}
                onRemove={(entryId) => navigation.navigate("TournamentReason", { tournamentId, entryId })}
              />
            ) : (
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
            )}
          </>
        )}

        {isHosting && (phase === "drawn" || phase === "finished") && hasFee ? (
          <HostEntries {...hostList} title="Entry Fees" caption="Only you see this. Mark each one once the Team has paid you." entries={teamsOf("accepted")} />
        ) : null}
        {isHosting && toPayBack ? (
          <HostEntries
            {...hostList}
            title="Entry Fees to give back"
            caption="These Teams paid you and are no longer in. Once you've given the Entry Fee back, mark it as not paid."
            entries={teamsOf("paidAndOut")}
          />
        ) : null}
        {actions.has("edit") && !board && isDrawn ? <Button variant="outline" label="Edit the name and note" onPress={openEdit} /> : null}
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
        {board?.canDraw && actions.has("draw") ? (
          <Button variant="lime" label="Make the draw" haptic="none" busy={draw.isPending} onPress={() => setDrawing(true)} />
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
      <ConfirmDialog
        open={drawing}
        onOpenChange={setDrawing}
        title="Make the draw?"
        description={drawWords(tournament, entries ?? [])}
        confirmLabel="Make the draw"
        cancelLabel="Not yet"
        onConfirm={() => draw.mutate()}
      />
    </View>
  );
}
