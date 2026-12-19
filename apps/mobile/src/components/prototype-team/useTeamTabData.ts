/**
 * PROTOTYPE: the Team tab's data and the Lineup draft, shared by the three variants so they render
 * the same content. Same queries as Spec 15's Team page, plus the Leaderboard for the rank.
 *
 * Which Team: the one Home shows (the first Team you captain, otherwise your first Team), until
 * "Your Teams" picks another. Which Format: the next match's Format, otherwise the Format of the
 * Team's most recently saved Lineup, otherwise 5v5.
 */
import type { FormatCode, MatchSummary, PlayerCard, TeamLineupSlot } from "@footconnect/shared";
import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth-context";
import { lineupProgress } from "../../lib/lineup-words";
import { nextScheduledMatch } from "../../lib/next-match";
import { queryKeys } from "../../lib/query-keys";
import { isCaptainMember, orderTeamMembers, teamsCaptainedBy } from "../../lib/team-summary";
import { FORMATION_CONFIGS, type TacticalPosition } from "../team/FormationBoard";
import { thud, tick } from "../prototype-shell/motion";

export const FORMATS: FormatCode[] = ["FIVE_A_SIDE", "SEVEN_A_SIDE", "ELEVEN_A_SIDE"];

/** Which primary positions suit which formation position, for "Fill from positions". */
const ROLE_FOR: Record<TacticalPosition["roleCategory"], string> = { GK: "GK", DEF: "DEF", MID: "MID", FWD: "FWD" };

export function useTeamTabData() {
  const { user } = useAuth();
  const nav = useNavigation<any>();
  const queryClient = useQueryClient();

  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const teams = teamsQuery.data ?? [];
  const captainTeams = teamsCaptainedBy(teams, user?.id);
  const [pickedTeamId, setPickedTeamId] = React.useState<string | null>(null);
  const activeId = (teams.find((t) => t.id === pickedTeamId) ?? captainTeams[0] ?? teams[0])?.id;

  const teamQuery = useQuery({
    queryKey: queryKeys.team(activeId ?? ""),
    queryFn: () => api.getTeam(activeId!),
    enabled: Boolean(activeId),
  });
  const team = teamQuery.data;
  const lineupsQuery = useQuery({
    queryKey: queryKeys.teamLineups(activeId ?? ""),
    queryFn: () => api.getTeamLineups(activeId!),
    enabled: Boolean(activeId),
  });
  const reliabilityQuery = useQuery({
    queryKey: queryKeys.teamReliability(activeId ?? ""),
    queryFn: () => api.getTeamReliability(activeId!),
    enabled: Boolean(activeId),
  });
  const leaderboardQuery = useQuery({
    queryKey: queryKeys.leaderboard("algiers", { pageSize: 50 }),
    queryFn: () => api.getLeaderboard({ area: "algiers", page: 1, pageSize: 50 }),
    enabled: Boolean(activeId),
  });
  const historyQuery = useQuery({
    queryKey: queryKeys.teamRatingHistory(activeId ?? "", { pageSize: 5 }),
    queryFn: () => api.getTeamRatingHistory(activeId!, { page: 1, pageSize: 5 }),
    enabled: Boolean(activeId),
  });
  const matchesQuery = useQuery({
    queryKey: queryKeys.myMatches("upcoming", { pageSize: 10 }),
    queryFn: () => api.getMyMatches({ page: 1, pageSize: 10, state: "upcoming" }),
    enabled: Boolean(activeId),
  });
  const invitationsQuery = useQuery({ queryKey: queryKeys.invitations, queryFn: () => api.getInvitations() });

  const nextMatch: MatchSummary | undefined = nextScheduledMatch(
    (matchesQuery.data?.items ?? []).filter((m) => m.homeTeamId === activeId || m.awayTeamId === activeId),
  );

  // The Format the tab opens on.
  const defaultFormat: FormatCode = React.useMemo(() => {
    if (nextMatch && FORMATS.includes(nextMatch.format as FormatCode)) return nextMatch.format as FormatCode;
    const latest = [...(lineupsQuery.data ?? [])].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
    return latest?.format ?? "FIVE_A_SIDE";
  }, [nextMatch, lineupsQuery.data]);
  const [chosenFormat, setChosenFormat] = React.useState<FormatCode | null>(null);
  React.useEffect(() => setChosenFormat(null), [activeId]);
  const format = chosenFormat ?? defaultFormat;
  const config = FORMATION_CONFIGS[format];
  const savedLineup = lineupsQuery.data?.find((l) => l.format === format) ?? null;

  // The draft: positionCode → userId. Starts from the saved Lineup.
  const [draft, setDraft] = React.useState<Map<string, string>>(new Map());
  const [dirty, setDirty] = React.useState(false);
  const [justSaved, setJustSaved] = React.useState(false);
  React.useEffect(() => {
    setDraft(new Map((savedLineup?.slots ?? []).map((s) => [s.positionCode, s.userId])));
    setDirty(false);
  }, [savedLineup, format]);

  const members: PlayerCard[] = team ? orderTeamMembers(team.members) : [];
  const memberById = new Map(members.map((m) => [m.userId, m]));
  const viewerIsCaptain = Boolean(team?.members.some((m) => m.userId === user?.id && isCaptainMember(m)));
  const canEdit = viewerIsCaptain && team?.status !== "ARCHIVED";
  const inLineup = new Set(draft.values());
  const bench = members.filter((m) => !inLineup.has(m.userId));
  const progress = lineupProgress({
    filled: [...draft.keys()].filter((code) => config.positions.some((p) => p.code === code)).length,
    needed: config.playerCount,
    hasGoalkeeper: draft.has("GK"),
    rosterSize: members.length,
  });

  const assign = (positionCode: string, userId: string) => {
    tick();
    setDraft((old) => {
      const next = new Map(old);
      for (const [pos, id] of next) if (id === userId) next.delete(pos);
      next.set(positionCode, userId);
      return next;
    });
    setDirty(true);
    setJustSaved(false);
  };
  const clear = (positionCode: string) => {
    setDraft((old) => {
      const next = new Map(old);
      next.delete(positionCode);
      return next;
    });
    setDirty(true);
    setJustSaved(false);
  };
  /** Fills empty positions with Players whose primary position matches, then anyone left. */
  const fillFromPositions = () => {
    thud();
    setDraft((old) => {
      const next = new Map(old);
      const used = new Set(next.values());
      const free = () => members.filter((m) => !used.has(m.userId));
      for (const pos of config.positions) {
        if (next.has(pos.code)) continue;
        const match = free().find((m) => m.primaryPosition === ROLE_FOR[pos.roleCategory]);
        if (match) {
          next.set(pos.code, match.userId);
          used.add(match.userId);
        }
      }
      for (const pos of config.positions) {
        if (next.has(pos.code)) continue;
        const any = free()[0];
        if (any) {
          next.set(pos.code, any.userId);
          used.add(any.userId);
        }
      }
      return next;
    });
    setDirty(true);
  };

  const save = useMutation({
    mutationFn: () => {
      const slots: TeamLineupSlot[] = config.positions.flatMap((pos, idx) => {
        const userId = draft.get(pos.code);
        return userId ? [{ userId, positionCode: pos.code, sortOrder: idx }] : [];
      });
      return api.setTeamLineup(activeId!, format, { formationCode: config.formationCode, slots });
    },
    onSuccess: () => {
      thud();
      setDirty(false);
      setJustSaved(true);
      void queryClient.invalidateQueries({ queryKey: queryKeys.teamLineups(activeId ?? "") });
    },
  });

  const [refreshing, setRefreshing] = React.useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all(
        [teamsQuery, teamQuery, lineupsQuery, reliabilityQuery, leaderboardQuery, historyQuery, matchesQuery, invitationsQuery]
          .filter((q) => !q.isPending || q.isError)
          .map((q) => q.refetch()),
      );
    } finally {
      setRefreshing(false);
    }
  };

  const toPlay = (screen: string, params?: object) => nav.navigate("Play", { screen, params, initial: false });

  return {
    user,
    teamsQuery,
    teams,
    teamQuery,
    lineupsQuery,
    team,
    activeId,
    pickTeam: (id: string) => {
      tick();
      setPickedTeamId(id);
    },
    viewerIsCaptain,
    canEdit,
    members,
    memberById,
    bench,
    format,
    setFormat: (f: FormatCode) => {
      tick();
      setChosenFormat(f);
    },
    config,
    savedLineup,
    draft,
    dirty,
    justSaved,
    progress,
    assign,
    clear,
    fillFromPositions,
    save,
    rank: leaderboardQuery.data?.items.find((e) => e.team.id === activeId)?.rank ?? null,
    reliability: reliabilityQuery.data,
    history: historyQuery.data?.items ?? [],
    nextMatch,
    invitations: invitationsQuery.data?.length ?? 0,
    refreshing,
    refresh,
    go: {
      match: (m: MatchSummary) => toPlay("MatchDetail", { matchId: m.id }),
      leaderboard: () => nav.navigate("Leaderboard"),
      invitations: () => nav.navigate("Invitations"),
      createTeam: () => nav.navigate("CreateTeam"),
      teamPage: () => activeId && nav.navigate("TeamDetail", { teamId: activeId }),
    },
  };
}

export type TeamTabData = ReturnType<typeof useTeamTabData>;
