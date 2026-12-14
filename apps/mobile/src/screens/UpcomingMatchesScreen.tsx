import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { MatchSummary, PaginatedMatches } from "@footconnect/shared";
import { colors, radii, spacing } from "@footconnect/ui";
import { Badge, Button, Card, Icon, Text } from "../components/legacy";
import { useAuth } from "../lib/auth-context";
import { api } from "../lib/api";
import { getMatchStatusMeta } from "../lib/match-helpers";
import type { PlayStackParamList } from "../navigation";
import { fontFamily } from "../theme/fonts";

type Props = NativeStackScreenProps<PlayStackParamList, "UpcomingMatches">;

export function UpcomingMatchesScreen({ navigation }: Props) {
  const { user } = useAuth();
  const [filterState, setFilterState] = useState<"upcoming" | "past">("upcoming");

  const {
    data,
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useQuery<PaginatedMatches>({
    queryKey: ["my-matches", filterState],
    queryFn: () =>
      api.getMyMatches({
        page: 1,
        pageSize: 50,
        state: filterState,
      }),
  });

  const matches = data?.items ?? [];
  const isForbidden =
    (error as any)?.status === 403 ||
    error?.message?.toLowerCase().includes("forbidden") ||
    error?.message?.toLowerCase().includes("permission");

  const renderMatchCard = ({ item }: { item: MatchSummary }) => {
    const isHomeCaptain = item.homeCaptainId === user?.id;
    const isAwayCaptain = item.awayCaptainId === user?.id;
    const isCaptain = isHomeCaptain || isAwayCaptain;
    const statusMeta = getMatchStatusMeta(item.status);

    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => navigation.navigate("MatchDetail", { matchId: item.id })}
        style={styles.cardTouchable}
      >
        <Card elite glow padded style={styles.matchCard}>
          {/* Header Row: Date/Time + Status Badge */}
          <View style={styles.cardHeader}>
            <View style={styles.dateWrap}>
              <Icon name="calendar" size={14} color={colors.primaryContainer} />
              <Text variant="labelSm" color={colors.primary} style={{ fontWeight: "700" }}>
                {item.algiersDateLabel.toUpperCase()}
              </Text>
            </View>

            <View style={styles.headerBadges}>
              {isCaptain && (
                <View style={styles.captainBadge}>
                  <Text style={styles.captainBadgeText}>CAPTAIN</Text>
                </View>
              )}
              <Badge
                label={statusMeta.label}
                tone={statusMeta.tone}
              />
            </View>
          </View>

          {/* Teams Matchup Row */}
          <View style={styles.versusRow}>
            {/* Home Team */}
            <View style={styles.teamCol}>
              <View style={styles.teamEmblem}>
                <Text style={styles.teamEmblemText}>
                  {item.homeTeam.name.slice(0, 2).toUpperCase()}
                </Text>
              </View>
              <Text
                variant="labelSm"
                color={colors.onSurface}
                numberOfLines={1}
                style={styles.teamName}
              >
                {item.homeTeam.name.toUpperCase()}
              </Text>
              <Text variant="caption" color={colors.onSurfaceVariant}>
                ELO: {item.homeTeam.elo}
              </Text>
            </View>

            {/* VS + Kickoff Badge */}
            <View style={styles.centerCol}>
              <View style={styles.vsBadge}>
                <Text style={styles.vsText}>VS</Text>
              </View>
              <Text style={styles.kickoffText}>{item.algiersKickoffLabel}</Text>
            </View>

            {/* Away Team */}
            <View style={styles.teamCol}>
              <View style={[styles.teamEmblem, { borderColor: colors.secondaryContainer }]}>
                <Text style={[styles.teamEmblemText, { color: colors.secondaryContainer }]}>
                  {item.awayTeam.name.slice(0, 2).toUpperCase()}
                </Text>
              </View>
              <Text
                variant="labelSm"
                color={colors.onSurface}
                numberOfLines={1}
                style={styles.teamName}
              >
                {item.awayTeam.name.toUpperCase()}
              </Text>
              <Text variant="caption" color={colors.onSurfaceVariant}>
                ELO: {item.awayTeam.elo}
              </Text>
            </View>
          </View>

          {/* Match Logistics Strip */}
          <View style={styles.logisticsStrip}>
            <View style={styles.logisticsItem}>
              <Icon name="map-pin" size={13} color={colors.onSurfaceVariant} />
              <Text variant="caption" color={colors.onSurfaceVariant} numberOfLines={1}>
                {item.pitch.name} ({item.pitch.city})
              </Text>
            </View>

            <View style={styles.logisticsPills}>
              <View style={styles.formatPill}>
                <Text style={styles.formatPillText}>
                  {item.format.replace(/_/g, " ")}
                </Text>
              </View>
              <View style={styles.feePill}>
                <Text style={styles.feePillText}>
                  {(item.priceAmountMinor / 100).toLocaleString()} {item.currency}
                </Text>
              </View>
            </View>
          </View>
        </Card>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.screen}>
      {/* Top Filter Tabs: Upcoming vs Past */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabBtn, filterState === "upcoming" && styles.tabBtnActive]}
          onPress={() => setFilterState("upcoming")}
          activeOpacity={0.8}
        >
          <Icon
            name="calendar"
            size={16}
            color={filterState === "upcoming" ? colors.onPrimary : colors.onSurfaceVariant}
          />
          <Text
            variant="labelSm"
            color={filterState === "upcoming" ? colors.onPrimary : colors.onSurfaceVariant}
            style={{ fontWeight: "700" }}
          >
            UPCOMING FIXTURES
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, filterState === "past" && styles.tabBtnActive]}
          onPress={() => setFilterState("past")}
          activeOpacity={0.8}
        >
          <Icon
            name="award"
            size={16}
            color={filterState === "past" ? colors.onPrimary : colors.onSurfaceVariant}
          />
          <Text
            variant="labelSm"
            color={filterState === "past" ? colors.onPrimary : colors.onSurfaceVariant}
            style={{ fontWeight: "700" }}
          >
            PAST MATCHES
          </Text>
        </TouchableOpacity>
      </View>

      {/* Forbidden State */}
      {isForbidden ? (
        <Card style={styles.errorCard}>
          <Icon name="shield" size={32} color={colors.danger} />
          <Text variant="titleS" color={colors.danger} style={{ marginTop: 8 }}>
            ACCESS FORBIDDEN
          </Text>
          <Text
            variant="caption"
            color={colors.onSurfaceVariant}
            style={{ textAlign: "center", marginTop: 4 }}
          >
            You do not have permission to view match fixtures. Only registered team members,
            designated captains, pitch owners, and admins have access.
          </Text>
          <Button
            label="Retry"
            size="sm"
            variant="secondary"
            onPress={() => refetch()}
            style={{ marginTop: 12, width: 140 }}
          />
        </Card>
      ) : error ? (
        /* Generic Error State with Retry */
        <Card style={styles.errorCard}>
          <Icon name="alert-triangle" size={32} color={colors.danger} />
          <Text variant="titleS" color={colors.danger} style={{ marginTop: 8 }}>
            FAILED TO LOAD MATCHES
          </Text>
          <Text
            variant="caption"
            color={colors.onSurfaceVariant}
            style={{ textAlign: "center", marginTop: 4 }}
          >
            {error instanceof Error ? error.message : "Unable to retrieve fixtures. Please check your connection."}
          </Text>
          <Button
            label="Retry"
            size="sm"
            variant="secondary"
            onPress={() => refetch()}
            style={{ marginTop: 12, width: 140 }}
          />
        </Card>
      ) : null}

      {/* Main Fixtures List */}
      {isLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primaryContainer} />
          <Text variant="bodySm" color={colors.onSurfaceVariant} style={{ marginTop: 12 }}>
            Loading fixtures in Algiers time...
          </Text>
        </View>
      ) : (
        <FlatList
          data={matches}
          keyExtractor={(item) => item.id}
          renderItem={renderMatchCard}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => void refetch()}
              tintColor={colors.primaryContainer}
              colors={[colors.primaryContainer]}
            />
          }
          ListEmptyComponent={
            !error ? (
              <Card style={styles.emptyCard}>
                <View style={styles.emptyIconCircle}>
                  <Icon name="trophy" size={36} color={colors.primaryContainer} />
                </View>
                <Text variant="headlineMd" color={colors.primary} style={styles.emptyTitle}>
                  {filterState === "upcoming" ? "NO UPCOMING FIXTURES" : "NO PAST MATCHES"}
                </Text>
                <Text
                  variant="caption"
                  color={colors.onSurfaceVariant}
                  style={styles.emptySubtitle}
                >
                  {filterState === "upcoming"
                    ? "Your team has no scheduled fixtures yet. Challenge a rival team or browse available pitch slots to get started!"
                    : "No match results recorded yet. Completed fixtures will appear here."}
                </Text>
                {filterState === "upcoming" && (
                  <Button
                    label="FIND AN OPPONENT"
                    size="md"
                    glow
                    onPress={() => navigation.navigate("PlayHome")}
                    icon={<Icon name="zap" size={16} color={colors.onPrimary} />}
                    style={{ marginTop: 16 }}
                  />
                )}
              </Card>
            ) : undefined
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
  tabBar: {
    flexDirection: "row",
    backgroundColor: colors.surfaceContainerHigh,
    padding: 6,
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    borderRadius: radii.md,
    gap: 6,
  },
  tabBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 10,
    borderRadius: radii.sm,
  },
  tabBtnActive: {
    backgroundColor: colors.primaryContainer,
  },
  listContent: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: 40,
  },
  cardTouchable: {
    marginBottom: spacing.xs,
  },
  matchCard: {
    padding: spacing.md,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingBottom: spacing.sm,
  },
  dateWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  headerBadges: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  captainBadge: {
    backgroundColor: "rgba(195, 244, 0, 0.15)",
    borderWidth: 1,
    borderColor: colors.primaryContainer,
    borderRadius: radii.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  captainBadgeText: {
    fontFamily: fontFamily.headline,
    fontSize: 9,
    color: colors.primaryContainer,
    letterSpacing: 0.5,
  },
  versusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.md,
  },
  teamCol: {
    flex: 1,
    alignItems: "center",
    gap: 4,
  },
  teamEmblem: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surfaceContainerHighest,
    borderWidth: 1.5,
    borderColor: colors.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  teamEmblemText: {
    fontFamily: fontFamily.display,
    fontSize: 18,
    color: colors.primaryContainer,
  },
  teamName: {
    fontFamily: fontFamily.headline,
    textAlign: "center",
    marginTop: 2,
  },
  centerCol: {
    alignItems: "center",
    paddingHorizontal: spacing.sm,
    gap: 4,
  },
  vsBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: colors.surfaceContainerHighest,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  vsText: {
    fontFamily: fontFamily.headline,
    fontSize: 12,
    color: colors.onSurfaceVariant,
    letterSpacing: 0.5,
  },
  kickoffText: {
    fontFamily: fontFamily.stats,
    fontSize: 13,
    color: colors.primaryContainer,
    fontWeight: "700",
  },
  logisticsStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: spacing.sm,
  },
  logisticsItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  logisticsPills: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  formatPill: {
    backgroundColor: colors.surfaceContainerHighest,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.sm,
  },
  formatPillText: {
    fontFamily: fontFamily.stats,
    fontSize: 11,
    color: colors.onSurface,
  },
  feePill: {
    backgroundColor: "rgba(0, 253, 147, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(0, 253, 147, 0.3)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.sm,
  },
  feePillText: {
    fontFamily: fontFamily.stats,
    fontSize: 11,
    color: "#00fd93",
    fontWeight: "700",
  },
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  errorCard: {
    margin: spacing.md,
    alignItems: "center",
    padding: spacing.lg,
    backgroundColor: "rgba(255, 84, 73, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 84, 73, 0.25)",
  },
  emptyCard: {
    alignItems: "center",
    padding: spacing.xl,
    marginTop: spacing.xl,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surfaceContainerHighest,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  emptyTitle: {
    fontFamily: fontFamily.headline,
    textAlign: "center",
  },
  emptySubtitle: {
    textAlign: "center",
    marginTop: spacing.xs,
    maxWidth: 280,
    lineHeight: 18,
  },
});
