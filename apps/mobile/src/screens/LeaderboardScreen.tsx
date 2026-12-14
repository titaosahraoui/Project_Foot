import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { LeaderboardEntry } from "@footconnect/shared";
import { colors, radii, spacing } from "@footconnect/ui";
import { api } from "../lib/api";
import { Badge, Button, Card, Icon, Text } from "../components/legacy";
import { fontFamily } from "../theme/fonts";
import { getReliabilityBadgeInfo } from "../lib/competition-ui";

type Props = NativeStackScreenProps<any, "Leaderboard">;

export function LeaderboardScreen({ navigation }: Props) {
  const [area, setArea] = useState("algiers");
  const pageSize = 20;

  const {
    data,
    isLoading,
    isRefetching,
    error,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["leaderboard", area, pageSize],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.getLeaderboard({ area, page: pageParam, pageSize }),
    getNextPageParam: (lastPage) => lastPage.page * lastPage.pageSize < lastPage.total ? lastPage.page + 1 : undefined,
  });

  const items = data?.pages.flatMap((page) => page.items) ?? [];
  const hasMore = hasNextPage;

  const renderRankBadge = (rank: number) => {
    let bg: string = colors.surfaceContainerHighest;
    let fg: string = colors.onSurface;
    if (rank === 1) {
      bg = "rgba(195, 244, 0, 0.2)";
      fg = colors.primaryContainer;
    } else if (rank === 2) {
      bg = "rgba(0, 253, 147, 0.15)";
      fg = colors.secondaryContainer;
    } else if (rank === 3) {
      bg = "rgba(255, 178, 0, 0.15)";
      fg = colors.draw;
    }

    return (
      <View style={[styles.rankBadge, { backgroundColor: bg }]}>
        <Text style={[styles.rankText, { color: fg }]}>#{rank}</Text>
      </View>
    );
  };

  const renderItem = ({ item }: { item: LeaderboardEntry }) => {
    const reliabilityInfo = getReliabilityBadgeInfo(item.reliability);
    const emblemLetters = item.team.name.slice(0, 2).toUpperCase();

    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => navigation.navigate("TeamDetail", { teamId: item.team.id })}
      >
        <Card style={styles.entryCard}>
          <View style={styles.entryRow}>
            {/* Rank Badge */}
            {renderRankBadge(item.rank)}

            {/* Team Emblem */}
            <View style={styles.teamEmblem}>
              <Text style={styles.teamEmblemText}>{emblemLetters}</Text>
            </View>

            {/* Team Info (Long name handling) */}
            <View style={styles.teamInfoCol}>
              <Text variant="titleS" color={colors.primary} numberOfLines={1}>
                {item.team.name}
              </Text>
              <Text variant="caption" color={colors.onSurfaceVariant} style={{ marginTop: 2 }}>
                {item.wins}W · {item.draws}D · {item.losses}L ({item.matchesPlayed} matches)
              </Text>
            </View>

            {/* Elo & Reliability Column */}
            <View style={styles.statsCol}>
              <Text style={styles.eloText}>{item.rating} ELO</Text>
              <View style={styles.badgeWrap}>
                <Badge label={reliabilityInfo.label} tone={reliabilityInfo.tone} />
              </View>
            </View>

            <Icon name="chevron-right" size={16} color={colors.textMuted} />
          </View>
        </Card>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.screen}>
      {/* Header Info Banner */}
      <View style={styles.bannerHeader}>
        <View style={styles.bannerRow}>
          <Icon name="trophy" size={20} color={colors.primaryContainer} />
          <View style={{ flex: 1 }}>
            <Text variant="labelSm" color={colors.primaryContainer} style={{ fontWeight: "700" }}>
              ALGIERS OFFICIAL STANDINGS
            </Text>
            <Text variant="caption" color={colors.onSurfaceVariant}>
              Only active teams with verified matches are ranked. Base Elo is 1000.
            </Text>
          </View>
        </View>

        {/* Area Tabs */}
        <View style={styles.areaFilterRow}>
          <TouchableOpacity
            style={[styles.areaChip, area === "algiers" && styles.areaChipActive]}
            onPress={() => setArea("algiers")}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.areaChipText,
                area === "algiers" ? styles.areaChipTextActive : styles.areaChipTextInactive,
              ]}
            >
              ALGIERS CENTRAL
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Main List */}
      {isLoading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.primaryContainer} />
          <Text variant="bodySmall" color={colors.onSurfaceVariant} style={{ marginTop: 12 }}>
            Loading Algiers leaderboard.
          </Text>
        </View>
      ) : error && !data ? (
        <View style={styles.centerContainer}>
          <Icon name="alert-triangle" size={32} color={colors.danger} />
          <Text variant="titleS" color={colors.danger} style={{ marginTop: 10 }}>
            Failed to Load Standings
          </Text>
          <Text variant="caption" color={colors.onSurfaceVariant} style={{ textAlign: "center", marginTop: 4 }}>
            {error instanceof Error ? error.message : "Network error"}
          </Text>
          <Button
            label="RETRY"
            size="sm"
            onPress={() => void refetch()}
            style={{ marginTop: 16 }}
          />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.centerContainer}>
          <Icon name="trophy" size={36} color={colors.textMuted} />
          <Text variant="titleS" color={colors.onSurface} style={{ marginTop: 12 }}>
            NO RANKED TEAMS YET
          </Text>
          <Text
            variant="caption"
            color={colors.onSurfaceVariant}
            style={{ textAlign: "center", marginTop: 6, maxWidth: 280 }}
          >
            Teams must complete at least 1 verified competitive match to enter the Algiers leaderboard.
          </Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.team.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching && !isFetchingNextPage}
              onRefresh={() => void refetch()}
              tintColor={colors.primaryContainer}
            />
          }
          ListFooterComponent={
            hasMore ? (
              <Button
                label="LOAD MORE TEAMS"
                variant="secondary"
                size="sm"
                onPress={() => void fetchNextPage()}
                loading={isFetchingNextPage}
                style={{ marginTop: spacing.md }}
              />
            ) : (
              <View style={{ height: 24 }} />
            )
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bgBase,
  },
  bannerHeader: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    backgroundColor: colors.surfaceContainerLow,
  },
  bannerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  areaFilterRow: {
    flexDirection: "row",
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  areaChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceContainerHigh,
  },
  areaChipActive: {
    backgroundColor: colors.primaryContainer,
  },
  areaChipText: {
    fontFamily: fontFamily.headline,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  areaChipTextActive: {
    color: colors.onPrimary,
  },
  areaChipTextInactive: {
    color: colors.onSurfaceVariant,
  },
  listContent: {
    padding: spacing.md,
    gap: spacing.xs,
  },
  entryCard: {
    padding: spacing.sm,
    borderRadius: radii.md,
  },
  entryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  rankBadge: {
    minWidth: 34,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: radii.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  rankText: {
    fontFamily: fontFamily.headline,
    fontSize: 12,
    fontWeight: "700",
  },
  teamEmblem: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceContainerHighest,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  teamEmblemText: {
    fontFamily: fontFamily.headline,
    fontSize: 12,
    color: colors.primaryContainer,
    fontWeight: "700",
  },
  teamInfoCol: {
    flex: 1,
    marginRight: spacing.xs,
  },
  statsCol: {
    alignItems: "flex-end",
    gap: 2,
  },
  eloText: {
    fontFamily: fontFamily.stats,
    fontSize: 14,
    color: colors.primary,
    fontWeight: "700",
  },
  badgeWrap: {
    marginTop: 2,
  },
  centerContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
});
