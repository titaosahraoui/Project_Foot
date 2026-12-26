import { ScreenState } from "@/components/screen";
import { Eyebrow, Segmented } from "@/components/stadium";
import { CITIES, type City, type TeamDetail } from "@footconnect/shared";
import { colors, stadium } from "@footconnect/ui";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { FlatList, RefreshControl, View, type ListViewToken } from "react-native";
import { LeaderboardRow, Podium, YourStanding } from "../components/leaderboard";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { teamStanding } from "../lib/division-standing";
import { cityChoice, leaderboardView, pinnedRow, standingLines } from "../lib/leaderboard-view";
import { queryKeys } from "../lib/query-keys";
import { activeTeam as pickActiveTeam } from "../lib/team-summary";
import { useOpenCities } from "../lib/use-open-cities";

const PAGE_SIZE = 100;

/**
 * One Leaderboard per city. It opens on your Team's home city, and a switch above it goes to the
 * other open cities. The switch stays put while a city loads or fails.
 */
export function LeaderboardScreen() {
  const { user } = useAuth();
  const [chosen, setChosen] = React.useState<City | null>(null);
  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const openCities = useOpenCities(true);

  // The home city isn't known until the Teams are: don't open on a city and then jump to another.
  if (teamsQuery.isPending) {
    return (
      <View className="flex-1 px-4 py-4">
        <ScreenState state="loading" />
      </View>
    );
  }

  // The active Team is Home's: the first one the viewer captains, otherwise the first Team.
  const activeTeam = pickActiveTeam(teamsQuery.data ?? [], user?.id);
  const { cities, city, isHome } = cityChoice({ openCities: openCities.data?.openCities, team: activeTeam, chosen });

  return (
    <View style={{ flex: 1 }}>
      {cities.length > 1 ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>
          <Segmented
            segments={cities.map((value) => ({ value, label: CITIES[value].name }))}
            value={city}
            onChange={setChosen}
            accessibilityLabel="City"
          />
        </View>
      ) : null}
      <CityLeaderboard
        key={city}
        city={city}
        activeTeam={isHome ? activeTeam : undefined}
        refetchTeams={teamsQuery.refetch}
      />
    </View>
  );
}

/**
 * A city's Podium and table: your standing with the gaps to the Teams around you, the top three on
 * plinths, then every ranked Team. Your row is marked in your crest's colour, never lime, and
 * pinned above the tab bar while it's off screen.
 */
function CityLeaderboard({
  city,
  activeTeam,
  refetchTeams,
}: {
  city: City;
  /** The viewer's Team, only when this is its home city: elsewhere it has no standing to show. */
  activeTeam: TeamDetail | undefined;
  refetchTeams: () => Promise<unknown>;
}) {
  const navigation = useNavigation<any>();
  const cityName = CITIES[city].name;
  const [refreshing, setRefreshing] = React.useState(false);
  // Assume the row is in view until the list reports otherwise, so the pin never flashes.
  const [viewerVisible, setViewerVisible] = React.useState(true);

  const board = useQuery({
    queryKey: queryKeys.leaderboard(city, { pageSize: PAGE_SIZE }),
    queryFn: () => api.getLeaderboard({ area: city, page: 1, pageSize: PAGE_SIZE }),
  });
  const rating = useQuery({
    queryKey: queryKeys.teamRating(activeTeam?.id ?? ""),
    queryFn: () => api.getTeamRating(activeTeam!.id),
    enabled: Boolean(activeTeam),
  });

  // The Team's own rating is fresher than the Teams list, which stands in until it loads.
  const viewerRating = rating.data ?? activeTeam?.competitive ?? null;
  const view = leaderboardView(
    board.data?.items ?? [],
    new Set(activeTeam ? [activeTeam.id] : []),
    viewerRating,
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
      await Promise.all([board.refetch(), refetchTeams(), activeTeam ? rating.refetch() : undefined]);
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
  // One source for the whole standing, so its Elo, Division and Unranked never contradict each other.
  const viewerSource = viewerRow ?? viewerRating;
  const viewerStanding = teamStanding(viewerSource);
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
                rank={rating.data?.rank ?? viewerRow?.rank}
                rankedTeamsCount={rating.data?.rankedTeamsCount ?? board.data.total}
                city={city}
                standing={viewerStanding}
                lines={standingLines(view.rows, view.viewerIndex, city)}
                onOpenLadder={() => navigation.navigate("DivisionLadder", { standing: viewerStanding })}
              />
            ) : null}
            <Podium rows={view.rows} onOpen={openTeam} />
            {view.rows.length > 0 ? (
              <View accessibilityRole="header">
                <Eyebrow>{`${cityName} · Elo`}</Eyebrow>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <ScreenState
            state="empty"
            title={`No ranked Teams in ${cityName} yet`}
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
            rating={viewerSource?.rating ?? 0}
            division={viewerStanding.level}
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
