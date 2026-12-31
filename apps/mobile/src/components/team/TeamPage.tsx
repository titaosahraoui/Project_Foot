import { ApiProblem } from "@/components/auth";
import { ConfirmDialog, ScreenState } from "@/components/screen";
import { Button, Entrance, haptics, Panel, StatusChip } from "@/components/stadium";
import type { FormatCode, MatchSummary, PlayerCard, TeamLineup, TeamLineupSlot } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Linking, Platform, RefreshControl, ScrollView, Text, View } from "react-native";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth-context";
import {
  bench,
  cardLabel,
  choosePlayer,
  FORMATIONS,
  lineupChanged,
  lineupProgress,
  matchesPlayed,
  matchesPlayedLabel,
  openingFormat,
  positionToFill,
  readOnlyCaption,
  type LineupDraft,
} from "../../lib/lineup";
import { nextScheduledMatch } from "../../lib/next-match";
import { mapsUrl } from "../../lib/place-words";
import { useOccupied } from "../../lib/player-activity";
import { queryKeys } from "../../lib/query-keys";
import { isCaptainMember, summarizeTeamDetail, teamTitleDetails } from "../../lib/team-summary";
import type { LineupPickResult } from "../../navigation";
import { FONT } from "../../theme/font-names";
import { HomeTitle, NextMatchCard, SectionHeading, TeamStanding } from "../home";
import { TournamentsWon } from "../tournament";
import { CaptainActions } from "./CaptainActions";
import { FormatChips } from "./FormatChips";
import { InviteTeam } from "./InviteTeam";
import { LineupPitch } from "./LineupPitch";
import { PlayerCardTile, PlayerFace } from "./PlayerCardTile";
import { TeamDetailSkeleton } from "./TeamSkeletons";

const BENCH_CARD = 86;

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * A Team as the Team tab and the Team page show it: the standing as a scoreboard, the Lineup as
 * player cards on a pitch at night, the bench, the next match, the Captain's actions and the
 * roster. The Captain taps a card to choose its Player in the pick sheet; Save Lineup floats above
 * the tab bar while the Lineup differs from the saved one. Everyone else reads the Lineup.
 */
/** The saved Lineup for a Format, as position code → user id; empty when there is none. */
function savedLineupDraft(lineups: readonly TeamLineup[] | undefined, format: FormatCode): LineupDraft {
  const saved = lineups?.find((l) => l.format === format);
  return new Map((saved?.slots ?? []).map((s) => [s.positionCode, s.userId]));
}

export function TeamPage({
  teamId,
  routeKey,
  pick,
  headerAction,
  onLeft,
}: {
  teamId: string;
  /** This page's route key, so the pick sheet hands its choice back here. */
  routeKey: string;
  pick: LineupPickResult | undefined;
  /** The top bar's one action, such as Your Teams on the Team tab. */
  headerAction?: () => React.ReactNode;
  /** After the viewer leaves the Team. */
  onLeft: () => void;
}) {
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = React.useState(false);
  const [chosenFormat, setChosenFormat] = React.useState<FormatCode | null>(null);
  // The Captain's unsaved edits, one Lineup per Format, so switching Format keeps them.
  const [edits, setEdits] = React.useState<Partial<Record<FormatCode, Map<string, string>>>>({});
  const [askLeave, setAskLeave] = React.useState(false);

  const teamQuery = useQuery({ queryKey: queryKeys.team(teamId), queryFn: () => api.getTeam(teamId) });
  const team = teamQuery.data;
  const isMember = Boolean(team?.members.some((m) => m.userId === user?.id));
  const lineupsQuery = useQuery({ queryKey: queryKeys.teamLineups(teamId), queryFn: () => api.getTeamLineups(teamId) });
  const matchesQuery = useQuery({
    queryKey: queryKeys.myMatches("upcoming", { pageSize: 10 }),
    queryFn: () => api.getMyMatches({ page: 1, pageSize: 10, state: "upcoming" }),
    enabled: isMember,
  });

  // A different Team starts from its own opening Format, with no edits.
  React.useEffect(() => {
    setChosenFormat(null);
    setEdits({});
  }, [teamId]);

  const nextMatch: MatchSummary | undefined = nextScheduledMatch(
    (matchesQuery.data?.items ?? []).filter((m) => m.homeTeamId === teamId || m.awayTeamId === teamId),
  );
  const lineups = lineupsQuery.data;
  // The opening Format waits for the next match, so the Lineup never jumps once it loads.
  const formatKnown = lineupsQuery.isSuccess && !(isMember && matchesQuery.isPending);
  const format = chosenFormat ?? openingFormat({ nextMatch, lineups: lineups ?? [] });
  const saved = lineups?.find((l) => l.format === format);
  const savedDraft = React.useMemo(() => savedLineupDraft(lineups, format), [lineups, format]);
  const draft = edits[format] ?? savedDraft;

  // A choice from the pick sheet, once: the Player moves to the position, with a haptic tick.
  const lastPick = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (!pick || pick.at === lastPick.current || pick.teamId !== teamId) return;
    lastPick.current = pick.at;
    setEdits((old) => ({
      ...old,
      [pick.format]: choosePlayer(old[pick.format] ?? savedLineupDraft(lineups, pick.format), pick.positionCode, pick.userId),
    }));
    haptics.tick();
  }, [pick, teamId, lineups]);

  const summary = team ? summarizeTeamDetail(team, user?.id) : undefined;
  const titleDetails = team && summary ? teamTitleDetails(team.memberCount, summary.viewerIsCaptain) : [];
  const titleKey = titleDetails.join("|");
  React.useLayoutEffect(() => {
    if (!team) return;
    navigation.setOptions({
      title: team.name,
      headerTitle: () => <HomeTitle team={team} details={titleDetails} />,
      headerRight: headerAction,
    });
    // titleKey stands for titleDetails, which is a new array each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation, team?.id, team?.name, titleKey, headerAction]);

  const formation = FORMATIONS[format];
  const editable = Boolean(summary?.canEditLineup);
  const members = summary?.members ?? [];
  const progress = lineupProgress(format, draft, members.length);
  const changed = editable && lineupChanged(draft, saved?.slots ?? []);

  // Every Format's edits, not only the one shown.
  const unsaved = (Object.keys(edits) as FormatCode[]).some((f) =>
    lineupChanged(edits[f]!, lineups?.find((l) => l.format === f)?.slots ?? []),
  );
  useOccupied(editable && unsaved);

  const save = useMutation({
    mutationFn: () => {
      const slots: TeamLineupSlot[] = formation.positions.flatMap((pos, sortOrder) => {
        const userId = draft.get(pos.code);
        return userId ? [{ userId, positionCode: pos.code, sortOrder }] : [];
      });
      return api.setTeamLineup(teamId, format, { formationCode: formation.formationCode, slots });
    },
    onSuccess: (lineup) => {
      haptics.success();
      // The saved Lineup replaces the edits at once, so nothing flickers back while it refetches.
      queryClient.setQueryData<TeamLineup[]>(queryKeys.teamLineups(teamId), (old) => [
        ...(old ?? []).filter((l) => l.format !== lineup.format),
        lineup,
      ]);
      setEdits((old) => {
        const { [lineup.format]: _done, ...rest } = old;
        return rest;
      });
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions("Lineup saved", { queue: true });
      void queryClient.invalidateQueries({ queryKey: queryKeys.teamLineups(teamId) });
    },
    onError: (err) => {
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions(errorText(err, "Couldn't save the Lineup."), { queue: true });
      }
    },
  });

  const leave = useMutation({
    mutationFn: () => api.leaveTeam(teamId, user!.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myTeams });
      // Its matches no longer ask for a Reply or show Who's coming, also on a page already open.
      void queryClient.invalidateQueries({ queryKey: queryKeys.myMatches() });
      void queryClient.resetQueries({ queryKey: queryKeys.allMatches });
      onLeft();
    },
  });

  const openPick = (positionCode: string) =>
    navigation.navigate("LineupPick", { teamId, format, positionCode, draft: [...draft.entries()], sourceKey: routeKey });

  // The grey Save Lineup still opens: it takes the Captain to the first position left to fill.
  const firstEmpty = positionToFill(format, draft);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        teamQuery.refetch(),
        lineupsQuery.refetch(),
        isMember ? matchesQuery.refetch() : null,
        queryClient.invalidateQueries({ queryKey: queryKeys.teamRating(teamId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.teamReliability(teamId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.teamLink(teamId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.teamRatingHistory(teamId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tournamentsWon(teamId) }),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  if (teamQuery.isPending) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenState state="loading" skeleton={<TeamDetailSkeleton />} />
      </View>
    );
  }
  if (teamQuery.isError || !team || !summary) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenState state="error" onRetry={() => void teamQuery.refetch()} />
      </View>
    );
  }

  const where = new Map([...draft.entries()].map(([pos, id]) => [id, pos]));
  const benched = bench(members, draft);
  // With nobody else in the Team yet, inviting them comes before everything else.
  const inviteFirst = editable && members.length === 1;
  // A Captain can't leave a Team that still has other Players: the Captaincy goes first.
  const canLeave = isMember && !(summary.viewerIsCaptain && team.members.length > 1);
  const openDirections = (match: MatchSummary) => {
    const platform = Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "web";
    void Linking.openURL(
      mapsUrl({ label: match.pitch.name, lat: match.pitch.latitude, lng: match.pitch.longitude, address: match.pitch.address }, platform),
    );
  };
  const openMatch = (match: MatchSummary) => navigation.navigate("MatchDetail", { matchId: match.id });

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: changed ? 104 : 32, gap: 26 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />}
      >
        {summary.isArchived ? (
          <View style={{ gap: 6 }}>
            <StatusChip word="Archived" icon={Archive} tone="neutral" />
            <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>
              This Team can't publish availability or receive challenges.
            </Text>
          </View>
        ) : null}

        {inviteFirst ? (
          <Panel title="Invite your Team">
            <InviteTeam team={team} lime />
          </Panel>
        ) : null}

        <Entrance index={0} style={{ gap: 10 }}>
          <TeamStanding team={team} onOpenLeaderboard={() => navigation.navigate("Leaderboard")} />
          <TournamentsWon teamId={teamId} onOpen={(tournamentId) => navigation.navigate("Tournament", { tournamentId })} />
        </Entrance>

        <Entrance index={1} style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <View accessible accessibilityRole="header" accessibilityLabel={`Lineup, ${formation.formationCode}`} style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
              <Text style={{ fontFamily: FONT.heading, fontSize: 22, letterSpacing: 0.4, textTransform: "uppercase", color: colors.textPrimary }}>
                Lineup
              </Text>
              <Text style={{ fontFamily: FONT.heading, fontSize: 22, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
                {formation.formationCode}
              </Text>
            </View>
            <FormatChips value={format} onChange={setChosenFormat} />
          </View>
          <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>
            {editable ? "Tap a card to choose its Player." : readOnlyCaption(format, Boolean(saved))}
          </Text>
          {lineupsQuery.isError ? (
            <ScreenState state="error" onRetry={() => void lineupsQuery.refetch()} />
          ) : !formatKnown ? (
            <ScreenState state="loading" />
          ) : (
            <LineupPitch format={format} draft={draft} members={members} editable={editable} onChoose={openPick} />
          )}
        </Entrance>

        <View style={{ gap: 10 }}>
          <SectionHeading count={benched.length}>Bench</SectionHeading>
          {benched.length === 0 ? (
            <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>Every Player is in the Lineup</Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 4 }}>
              {benched.map((m) => (
                <PlayerCardTile
                  key={m.userId}
                  width={BENCH_CARD}
                  code={m.primaryPosition ?? "SUB"}
                  line="bench"
                  player={m}
                  isCaptain={isCaptainMember(m)}
                  label={cardLabel({ positionLabel: "Bench", player: m, isCaptain: isCaptainMember(m) })}
                />
              ))}
            </ScrollView>
          )}
        </View>

        {isMember ? (
          matchesQuery.isPending ? (
            <ScreenState state="loading" />
          ) : matchesQuery.isError ? (
            <View style={{ gap: 10 }}>
              <SectionHeading>Next match</SectionHeading>
              <ScreenState state="error" onRetry={() => void matchesQuery.refetch()} />
            </View>
          ) : (
            <NextMatchCard
              match={nextMatch}
              now={new Date()}
              onOpen={openMatch}
              onSetLineup={openMatch}
              onDirections={openDirections}
            />
          )
        ) : null}

        {summary.canManage && user ? (
          <Panel title="Captain's actions">
            <CaptainActions team={team} viewerId={user.id} inviteShownFirst={inviteFirst} />
          </Panel>
        ) : null}

        <View style={{ gap: 4 }}>
          <SectionHeading count={members.length}>Roster</SectionHeading>
          {members.map((m, i) => (
            <RosterRow key={m.userId} member={m} at={where.get(m.userId)} isYou={m.userId === user?.id} first={i === 0} />
          ))}
        </View>

        {canLeave ? (
          <View style={{ gap: 10 }}>
            <ApiProblem title="Couldn't leave the Team" message={leave.isError ? errorText(leave.error, "Try again.") : undefined} />
            <Button variant="outline" label="Leave the Team" busy={leave.isPending} onPress={() => setAskLeave(true)} />
            <ConfirmDialog
              open={askLeave}
              onOpenChange={setAskLeave}
              title={`Leave ${team.name}?`}
              description="You need an invitation or the Team code to come back."
              confirmLabel="Leave"
              cancelLabel="Stay"
              onConfirm={() => leave.mutate()}
            />
          </View>
        ) : isMember ? (
          <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>
            Transfer the Captaincy before you leave the Team.
          </Text>
        ) : null}
      </ScrollView>

      {changed ? (
        <View pointerEvents="box-none" style={{ position: "absolute", left: 16, right: 16, bottom: 12, gap: 8 }}>
          <ApiProblem title="Couldn't save the Lineup" message={save.isError ? errorText(save.error, "Check your connection and try again.") : undefined} />
          {progress.ready ? (
            <Button variant="lime" label="Save Lineup" haptic="none" busy={save.isPending} onPress={() => save.mutate()} />
          ) : (
            <Button
              variant="missing"
              label={progress.missing ?? "Save Lineup"}
              accessibilityLabel={`Save Lineup: ${progress.missing}`}
              accessibilityHint={firstEmpty ? "Opens the position left to fill" : undefined}
              onPress={() => (firstEmpty ? openPick(firstEmpty) : undefined)}
            />
          )}
        </View>
      ) : null}
    </View>
  );
}

/** One roster row: the Player, where they are in this Lineup or Bench, the C and matches played. One item. */
function RosterRow({ member, at, isYou, first }: { member: PlayerCard; at: string | undefined; isYou: boolean; first: boolean }) {
  const captain = isCaptainMember(member);
  const name = isYou ? `${member.displayName} (you)` : member.displayName;
  const meta = [captain ? "Captain" : undefined, at ?? "Bench", matchesPlayed(member.verifiedAppearances)].filter(
    (p): p is string => Boolean(p),
  );
  const label = [name, captain ? "Captain" : undefined, at ? `in the Lineup at ${at}` : "on the bench", matchesPlayedLabel(member.verifiedAppearances)]
    .filter(Boolean)
    .join(", ");
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{
        minHeight: 56,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 8,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.borderSubtle,
      }}
    >
      <PlayerFace name={member.displayName} uri={member.avatarUrl} size={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>{name}</Text>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
          {meta.join("  ·  ")}
        </Text>
      </View>
    </View>
  );
}
