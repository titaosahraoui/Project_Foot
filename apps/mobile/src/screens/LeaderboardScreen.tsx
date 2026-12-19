import { ScreenState } from "@/components/screen";
import { Icon } from "@/components/ui/icon";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import type { LeaderboardEntry, TeamCompetitiveSummary } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { Medal } from "lucide-react-native";
import * as React from "react";
import { FlatList, Pressable, RefreshControl, View, type ListViewToken } from "react-native";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { leaderboardView } from "../lib/leaderboard-view";
import { queryKeys } from "../lib/query-keys";
import { teamsCaptainedBy } from "../lib/team-summary";
import { recordWords } from "../lib/team-words";

const AREA = "algiers";
const PAGE_SIZE = 100;

type Row = LeaderboardEntry & { isViewer: boolean };

/** One Team's line: rank, name (wrapping), Elo and record. The viewer's Team has a lime ring. */
function LeaderboardRow({
  rank,
  name,
  detail,
  detailLabel,
  isViewer,
  onPress,
}: {
  rank: number | null;
  name: string;
  /** The Elo and record on screen, or "Unranked · No verified match yet". */
  detail: string;
  detailLabel: string;
  isViewer: boolean;
  onPress?: () => void;
}) {
  const label = [isViewer ? "Your Team" : undefined, rank === null ? undefined : `No. ${rank}`, name, detailLabel]
    .filter((part): part is string => Boolean(part))
    .join(", ");
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={label}
      className={cn(
        "min-h-14 flex-row items-center gap-3 rounded-lg px-3 py-3",
        isViewer && "border-primary border-2",
        onPress && "active:opacity-70",
      )}
    >
      <Text className="font-sans-semibold text-muted-foreground w-9 text-base tabular-nums">
        {rank === null ? "" : rank}
      </Text>
      <View className="flex-1 gap-1">
        <Text className="font-sans-medium text-foreground text-base">{name}</Text>
        <Text className="text-muted-foreground text-sm tabular-nums">{detail}</Text>
      </View>
    </Pressable>
  );
}

function entryDetail(e: { rating: number; wins: number; draws: number; losses: number }) {
  const record = recordWords(e);
  return { detail: `${e.rating} Elo · ${record.text}`, detailLabel: `${e.rating} Elo, ${record.label}` };
}

/**
 * The Algiers leaderboard: one list of ranked Teams. The viewer's Team is marked, and pinned
 * at the bottom when it's off screen; an Unranked Team is explained.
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

  const teams = teamsQuery.data ?? [];
  // The active Team is Home's: the first one the viewer captains, otherwise the first Team.
  const activeTeam = teamsCaptainedBy(teams, user?.id)[0] ?? teams[0];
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
      await Promise.all([board.refetch(), teamsQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  const openTeam = (teamId: string) => navigation.navigate("TeamDetail", { teamId });

  if (board.isPending) {
    return (
      <View className="bg-transparent flex-1 px-4 py-4">
        <ScreenState state="loading" />
      </View>
    );
  }
  if (board.isError) {
    return (
      <View className="bg-transparent flex-1 px-4 py-4">
        <ScreenState state="error" onRetry={() => void board.refetch()} />
      </View>
    );
  }

  const pinned = (() => {
    if (view.viewerIndex !== null) {
      if (viewerVisible) return null;
      const row = view.rows[view.viewerIndex]!;
      return <LeaderboardRow rank={row.rank} name={row.team.name} isViewer {...entryDetail(row)} onPress={() => openTeam(row.team.id)} />;
    }
    if (!activeTeam) return null;
    if (view.viewerUnranked) {
      return (
        <LeaderboardRow
          rank={null}
          name={activeTeam.name}
          isViewer
          detail="Unranked · No verified match yet"
          detailLabel="Unranked, no verified match yet"
          onPress={() => openTeam(activeTeam.id)}
        />
      );
    }
    // Ranked, but below the rows loaded: its own numbers, with no rank.
    const c: TeamCompetitiveSummary = activeTeam.competitive;
    return <LeaderboardRow rank={null} name={activeTeam.name} isViewer {...entryDetail(c)} onPress={() => openTeam(activeTeam.id)} />;
  })();

  return (
    <View className="bg-transparent flex-1">
      <FlatList
        data={view.rows}
        keyExtractor={(row) => row.team.id}
        contentContainerClassName="px-4 pb-6 pt-4"
        ItemSeparatorComponent={() => <Separator />}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />
        }
        ListHeaderComponent={
          <View className="flex-row items-center gap-2 pb-3">
            <Icon as={Medal} aria-hidden className="text-muted-foreground size-5" />
            <Text className="text-text-secondary text-base">Algiers</Text>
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
            name={item.team.name}
            isViewer={item.isViewer}
            {...entryDetail(item)}
            onPress={() => openTeam(item.team.id)}
          />
        )}
      />
      {pinned ? <View className="border-border bg-background border-t px-4 py-2">{pinned}</View> : null}
    </View>
  );
}
