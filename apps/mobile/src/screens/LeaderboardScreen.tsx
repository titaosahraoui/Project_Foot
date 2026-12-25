import { ScreenState } from "@/components/screen";
import { Eyebrow } from "@/components/stadium";
import { colors, stadium } from "@footconnect/ui";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { FlatList, RefreshControl, View, type ListViewToken } from "react-native";
import { LeaderboardRow, Podium, YourStanding } from "../components/leaderboard";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { teamStanding } from "../lib/division-standing";
import { leaderboardView, pinnedRow, standingLines } from "../lib/leaderboard-view";
import { queryKeys } from "../lib/query-keys";
import { activeTeam as pickActiveTeam } from "../lib/team-summary";

const AREA = "algiers";
const PAGE_SIZE = 100;

/**
 * The Algiers Leaderboard, Podium and table: your standing with the gaps to the Teams around you,
 * the top three on plinths, then every ranked Team. Your row is marked in your crest's colour,
 * never lime, and pinned above the tab bar while it's off screen.
 */
export function LeaderboardScreen() {
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const [refreshing, setRefreshing] = React.useState(false);
  // Assume the row is in view until the list reports otherwise, so the pin never flashes.
  const [viewerVisible, setViewerVisible] = React.useState(true);

  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const board = useQuery({
    queryKey: queryKeys.leaderboard(AREA, { pageSize: PAGE_SIZE }),
    queryFn: () => api.getLeaderboard({ area: AREA, page: 1, pageSize: PAGE_SIZE }),
  });

  // The active Team is Home's: the first one the viewer captains, otherwise the first Team.
  const activeTeam = pickActiveTeam(teamsQuery.data ?? [], user?.id);
  const rating = useQuery({
    queryKey: queryKeys.teamRating(activeTeam?.id ?? ""),
    queryFn: () => api.getTeamRating(activeTeam!.id),
    enabled: Boolean(activeTeam),
  });

  const view = leaderboardView(
    board.data?.items ?? [],
    new Set(activeTeam ? [activeTeam.id] : []),
    activeTeam ? activeTeam.competitive : null,
  );

  const viewerIndexRef = React.useRef(view.viewerIndex);
  viewerIndexRef.current = view.viewerIndex;
  // FlatList needs the same callback on every render.
  const onViewableItemsChanged = React.useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    setViewerVisible(viewableItems.some((v) => v.index === viewerIndexRef.current));
  }).current;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([board.refetch(), teamsQuery.refetch(), activeTeam ? rating.refetch() : undefined]);
    } finally {
      setRefreshing(false);
    }
  };

  const openTeam = (teamId: string) => navigation.navigate("TeamDetail", { teamId });

  if (board.isPending) {
    return (
      <View className="flex-1 px-4 py-4">
        <ScreenState state="loading" />
      </View>
    );
  }
  if (board.isError) {
    return (
      <View className="flex-1 px-4 py-4">
        <ScreenState state="error" onRetry={() => void board.refetch()} />
      </View>
    );
  }

  const viewerRow = view.viewerIndex === null ? null : view.rows[view.viewerIndex]!;
  const viewerElo = activeTeam
    ? Math.round(viewerRow?.rating ?? rating.data?.rating ?? activeTeam.competitive.rating)
    : 0;
  const viewerDivision = viewerRow?.division ?? rating.data?.division ?? activeTeam?.competitive.division ?? null;
  const viewerStanding = teamStanding({
    rating: viewerElo,
    division: viewerDivision,
    matchesPlayed: viewerRow?.matchesPlayed ?? activeTeam?.competitive.matchesPlayed ?? 0,
  });
  const pin = pinnedRow({
    rows: view.rows,
    viewerIndex: view.viewerIndex,
    viewerVisible,
    hasTeam: Boolean(activeTeam),
    unranked: view.viewerUnranked,
    rank: rating.data?.rank,
  });

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={view.rows}
        keyExtractor={(row) => row.team.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24, gap: 4 }}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />
        }
        ListHeaderComponent={
          <View style={{ gap: 22, paddingBottom: 10 }}>
            {activeTeam ? (
              <YourStanding
                team={activeTeam}
                rank={view.viewerUnranked ? null : (rating.data?.rank ?? viewerRow?.rank)}
                rankedTeamsCount={rating.data?.rankedTeamsCount ?? board.data.total}
                standing={viewerStanding}
                lines={standingLines(view.rows, view.viewerIndex)}
                onOpenLadder={() => navigation.navigate("DivisionLadder", { standing: viewerStanding })}
              />
            ) : null}
            <Podium rows={view.rows} onOpen={openTeam} />
            {view.rows.length > 0 ? (
              <View accessibilityRole="header">
                <Eyebrow>Algiers · Elo</Eyebrow>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <ScreenState
            state="empty"
            title="No ranked Teams yet"
            message="A Team is ranked after its first verified match."
          />
        }
        renderItem={({ item }) => (
          <LeaderboardRow
            rank={item.rank}
            team={item.team}
            rating={item.rating}
            division={item.division ?? null}
            matchesPlayed={item.matchesPlayed}
            wins={item.wins}
            draws={item.draws}
            losses={item.losses}
            isViewer={item.isViewer}
            onPress={() => openTeam(item.team.id)}
          />
        )}
      />
      {pin && activeTeam ? (
        <View
          style={{
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderTopWidth: 1,
            borderTopColor: colors.borderSubtle,
            backgroundColor: stadium.barSurface,
          }}
        >
          <LeaderboardRow
            rank={pin.rank}
            team={activeTeam}
            rating={viewerElo}
            division={viewerDivision}
            matchesPlayed={activeTeam.competitive.matchesPlayed}
            wins={activeTeam.competitive.wins}
            draws={activeTeam.competitive.draws}
            losses={activeTeam.competitive.losses}
            isViewer
            note={pin.note}
            onPress={() => openTeam(activeTeam.id)}
          />
        </View>
      ) : null}
    </View>
  );
}
