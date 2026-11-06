import React, { useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import type {
  LeaderboardEntry,
  OpponentRecommendation,
  PaginatedLeaderboard,
  PaginatedMatches,
  PaginatedRecommendations,
  PaginatedRatingHistory,
  TeamAvailability,
  TeamReliabilitySummary,
} from "@footconnect/shared";
import { colors, spacing, radii } from "@footconnect/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Icon,
  Text,
  TrustSignalRing,
} from "../components/ui";
import { fontFamily } from "../theme/fonts";
import {
  formatRatingMovement,
  formatVerificationMethod,
  getAlgiersRankDisplay,
  getReliabilityBadgeInfo,
} from "../lib/competition-ui";
import { getRatingDisplay } from "../lib/rating-display";

export function HomeScreen() {
  const { user } = useAuth();
  const nav = useNavigation<any>();

  // 1. My teams query
  const {
    data: teams,
    isLoading: isLoadingTeams,
    refetch: refetchTeams,
  } = useQuery({
    queryKey: ["myTeams"],
    queryFn: () => api.getMyTeams(),
  });

  const activeTeam = teams && teams.length > 0 ? teams[0] : null;

  // 2. Next fixture query
  const {
    data: upcomingMatchesData,
    isLoading: isLoadingMatches,
    refetch: refetchMatches,
  } = useQuery<PaginatedMatches>({
    queryKey: ["my-matches", "upcoming", "next"],
    queryFn: () => api.getMyMatches({ page: 1, pageSize: 1, state: "upcoming" }),
  });

  // 3. Pending Viewer Action Queue for Captain Outcome Reviews
  const { data: actionQueue, refetch: refetchActionQueue } = useQuery({
    queryKey: ["viewer-action-queue"],
    queryFn: () => api.getViewerActionQueue(),
    refetchInterval: 15000,
  });

  // 4. Algiers Leaderboard query (for calculating real rank and recommended opponents)
  const {
    data: leaderboardData,
    isLoading: isLoadingLeaderboard,
    refetch: refetchLeaderboard,
  } = useQuery<PaginatedLeaderboard>({
    queryKey: ["leaderboard", "algiers"],
    queryFn: () => api.getLeaderboard({ area: "algiers", page: 1, pageSize: 50 }),
  });

  // 5. Active team rating history (latest 5 matches)
  const {
    data: historyData,
    isLoading: isLoadingHistory,
    refetch: refetchHistory,
  } = useQuery<PaginatedRatingHistory>({
    queryKey: ["teamRatingHistory", activeTeam?.id],
    queryFn: () => api.getTeamRatingHistory(activeTeam!.id, { page: 1, pageSize: 5 }),
    enabled: !!activeTeam?.id,
  });

  // 6. Active team reliability summary
  const { data: reliabilityData, refetch: refetchReliability } = useQuery<TeamReliabilitySummary>({
    queryKey: ["teamReliability", activeTeam?.id],
    queryFn: () => api.getTeamReliability(activeTeam!.id),
    enabled: !!activeTeam?.id,
  });

  // 7. Team availability query (to query recommendations)
  const { data: myAvailabilities, refetch: refetchAvailabilities } = useQuery<TeamAvailability[]>({
    queryKey: ["myAvailability"],
    queryFn: () => api.getMyAvailability(),
    enabled: !!activeTeam?.id,
  });

  const activeAvailability = myAvailabilities && myAvailabilities.length > 0 ? myAvailabilities[0] : null;

  // 8. Matchmaking recommendations if availability exists
  const { data: recommendationsData, refetch: refetchRecommendations } = useQuery<PaginatedRecommendations>({
    queryKey: ["recommendations", activeAvailability?.id],
    queryFn: () => api.getRecommendations(activeAvailability!.id, { page: 1, pageSize: 3 }),
    enabled: !!activeAvailability?.id,
  });

  const [isRefreshing, setIsRefreshing] = useState(false);
  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        refetchTeams(),
        refetchMatches(),
        refetchActionQueue(),
        refetchLeaderboard(),
        refetchHistory(),
        refetchReliability(),
        refetchAvailabilities(),
        refetchRecommendations(),
      ]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const nextMatch = upcomingMatchesData?.items?.[0] ?? null;
  const firstName = user?.displayName ? user.displayName.toUpperCase() : "PLAYER";

  // Derive rank & reliability info
  const rankDisplay = getAlgiersRankDisplay(activeTeam?.id, leaderboardData?.items);
  const reliabilityInfo = getReliabilityBadgeInfo(reliabilityData ?? activeTeam?.reliability);

  const competitive = activeTeam?.competitive ?? {
    rating: activeTeam?.skillRating ?? 0,
    matchesPlayed: (activeTeam?.wins ?? 0) + (activeTeam?.losses ?? 0),
    wins: activeTeam?.wins ?? 0,
    draws: 0,
    losses: activeTeam?.losses ?? 0,
  };
  const ratingDisplay = getRatingDisplay(competitive);

  const latestHistory = historyData?.items && historyData.items.length > 0 ? historyData.items[0] : null;

  // Recommended opponents fallback to leaderboard teams when no availability exists
  const recommendedFromLeaderboard: LeaderboardEntry[] = (leaderboardData?.items ?? [])
    .filter((entry) => entry.team.id !== activeTeam?.id)
    .slice(0, 3);

  const hasRecommendations =
    (recommendationsData?.items && recommendationsData.items.length > 0) ||
    recommendedFromLeaderboard.length > 0;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* Top App Bar (Header) */}
      <View style={styles.headerBar}>
        <View style={styles.headerProfile}>
          <Avatar name={user?.displayName || "Player"} size={42} />
          <View>
            <Text style={styles.headerSubtitle}>L'ÉLITE D'ALGER,</Text>
            <Text style={styles.headerTitle}>{firstName}.</Text>
          </View>
        </View>

        {/* Leaderboard Quick Link Button */}
        <TouchableOpacity
          style={styles.leaderboardHeaderBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Algiers Rankings Leaderboard"
          onPress={() => nav.navigate("Teams", { screen: "Leaderboard" })}
        >
          <Icon name="trophy" color={colors.primaryContainer} size={18} />
          <Text style={styles.leaderboardHeaderBtnText}>RANKINGS</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primaryContainer}
            colors={[colors.primaryContainer]}
          />
        }
      >
        {/* Pending Match Outcome Review Alert */}
        {actionQueue?.captainReviewsPending && actionQueue.captainReviewsPending.length > 0 && (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() =>
              nav.navigate("Play", {
                screen: "OutcomeReview",
                params: { outcomeId: actionQueue.captainReviewsPending[0].id },
              })
            }
          >
            <Card style={styles.actionBannerCard}>
              <View style={styles.actionBannerTop}>
                <View style={styles.actionIconBox}>
                  <Icon name="alert-triangle" size={18} color={colors.primaryContainer} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="labelSm" color={colors.primaryContainer} style={styles.actionBannerTitle}>
                    MATCH OUTCOME NEEDS REVIEW ({actionQueue.captainReviewsPending.length})
                  </Text>
                  <Text variant="bodySm" color={colors.onSurface} style={{ marginTop: 2 }}>
                    Pitch owner submitted an attendance report. Tap to review, accept or dispute before the 24h deadline.
                  </Text>
                </View>
              </View>
            </Card>
          </TouchableOpacity>
        )}

        {/* TEAM COMPETITIVE HERO CARD */}
        {isLoadingTeams ? (
          <Card padded style={styles.teamCard}>
            <ActivityIndicator size="small" color={colors.primaryContainer} />
            <Text variant="caption" color={colors.onSurfaceVariant} style={{ textAlign: "center", marginTop: 6 }}>
              Loading team profile.
            </Text>
          </Card>
        ) : !activeTeam ? (
          /* NO TEAM STATE */
          <Card padded style={styles.noTeamCard}>
            <View style={styles.noTeamHeader}>
              <Icon name="users" color={colors.primaryContainer} size={28} />
              <View style={{ flex: 1 }}>
                <Text variant="titleS" color={colors.primary}>
                  NO ACTIVE TEAM
                </Text>
                <Text variant="caption" color={colors.onSurfaceVariant} style={{ marginTop: 2 }}>
                  Create or join a team to earn an Elo rating and compete on the Algiers leaderboard.
                </Text>
              </View>
            </View>

            <View style={styles.noTeamActions}>
              <Button
                label="CREATE TEAM"
                size="sm"
                onPress={() => nav.navigate("Teams", { screen: "CreateTeam" })}
              />
              <Button
                label="VIEW STANDINGS"
                variant="secondary"
                size="sm"
                onPress={() => nav.navigate("Teams", { screen: "Leaderboard" })}
              />
            </View>
          </Card>
        ) : (
          /* ACTIVE TEAM PRESENT */
          <Card elite glow padded style={styles.teamCard}>
            <View style={styles.teamCardTop}>
              <View style={{ flex: 1, marginRight: spacing.xs }}>
                {/* Long team name truncated cleanly */}
                <Text variant="headlineLgMobile" color={colors.primary} numberOfLines={1}>
                  {activeTeam.name.toUpperCase()}
                </Text>

                {/* Algiers Rank Display & Navigation */}
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => nav.navigate("Teams", { screen: "Leaderboard" })}
                  style={styles.rankPill}
                >
                  <Icon name="trophy" size={12} color={colors.primaryContainer} />
                  <Text variant="labelSm" color={colors.primaryContainer} style={{ fontWeight: "700" }}>
                    {rankDisplay.displayText}
                  </Text>
                  <Icon name="chevron-right" size={12} color={colors.primaryContainer} />
                </TouchableOpacity>
              </View>

              <View style={styles.headerBadgesCol}>
                <View style={styles.roleBadge}>
                  <Text style={styles.roleBadgeText}>CAPTAIN</Text>
                </View>

                {/* Reliability Badge (NEW or Established) */}
                <Badge label={reliabilityInfo.badgeText} tone={reliabilityInfo.tone} />
              </View>
            </View>

            {/* Rating Movement & Statistics Section */}
            <View style={styles.teamCardBottom}>
              <View style={styles.eloContainer}>
                <Text variant="caption" color={colors.textSecondary} style={{ letterSpacing: 0.5 }}>
                  COMPETITIVE ELO RATING
                </Text>

                {latestHistory && ratingDisplay.isRated ? (
                  /* Real rating movement from verified history */
                  (() => {
                    const movement = formatRatingMovement(
                      latestHistory.ratingBefore,
                      latestHistory.ratingChange,
                      latestHistory.ratingAfter,
                    );
                    const method = formatVerificationMethod(latestHistory.match?.verificationMethod);
                    const opp = latestHistory.opponent?.name ?? "Opponent";

                    return (
                      <View style={styles.movementBox}>
                        <View style={styles.movementRow}>
                          <Text style={styles.movementNumber}>{movement.before}</Text>
                          <Text style={styles.movementArrow}> → </Text>
                          <Text
                            style={[
                              styles.movementNumber,
                              {
                                color:
                                  movement.tone === "win"
                                    ? colors.secondaryContainer
                                    : movement.tone === "loss"
                                      ? colors.danger
                                      : colors.draw,
                                fontWeight: "700",
                              },
                            ]}
                          >
                            {movement.formattedDelta}
                          </Text>
                          <Text style={styles.movementArrow}> → </Text>
                          <Text style={styles.movementNumber}>{movement.after}</Text>
                        </View>
                        <Text variant="caption" color={colors.onSurfaceVariant} numberOfLines={1}>
                          {method} · vs {opp}
                        </Text>
                      </View>
                    );
                  })()
                ) : (
                  /* No real rating yet: Unranked, no gain shown */
                  <View style={styles.movementBox}>
                    <Text style={styles.baseEloText}>
                      {ratingDisplay.isRated ? `${ratingDisplay.label} ELO` : ratingDisplay.label}
                    </Text>
                    <Text variant="caption" color={colors.onSurfaceVariant}>
                      {ratingDisplay.isRated
                        ? "Rated from verified matches"
                        : "Play a verified match to earn a rating"}
                    </Text>
                  </View>
                )}
              </View>

              {/* Record Summary */}
              <View style={styles.recordCol}>
                <Text variant="caption" color={colors.textSecondary}>
                  RECORD
                </Text>
                <Text style={styles.recordNumbers}>
                  {competitive.wins}W - {competitive.draws}D - {competitive.losses}L
                </Text>
                <Text variant="caption" color={colors.textMuted}>
                  {reliabilityInfo.description}
                </Text>
              </View>
            </View>

            {/* Standings Link Footer */}
            <TouchableOpacity
              style={styles.teamCardFooterLink}
              onPress={() => nav.navigate("Teams", { screen: "Leaderboard" })}
              activeOpacity={0.7}
            >
              <Text style={styles.teamCardFooterText}>
                {rankDisplay.isRanked
                  ? `Ranked #${rankDisplay.rank} in Algiers · View Standings →`
                  : `Play matches to enter Algiers Leaderboard →`}
              </Text>
            </TouchableOpacity>
          </Card>
        )}

        {/* NEXT MATCH FIXTURE SECTION */}
        {isLoadingMatches ? (
          <Card style={styles.matchCard}>
            <ActivityIndicator size="small" color={colors.primaryContainer} />
            <Text variant="caption" color={colors.onSurfaceVariant} style={{ textAlign: "center", marginTop: 6 }}>
              Checking upcoming fixtures.
            </Text>
          </Card>
        ) : nextMatch ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() =>
              nav.navigate("Play", {
                screen: "MatchDetail",
                params: { matchId: nextMatch.id },
              })
            }
          >
            <Card style={styles.matchCard}>
              <View style={styles.matchCardHeader}>
                <View style={styles.matchBadgeRow}>
                  <Icon name="trophy" color={colors.primaryContainer} size={16} />
                  <Text variant="labelSm" color={colors.primary} style={{ fontWeight: "700" }}>
                    NEXT FIXTURE
                  </Text>
                </View>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => nav.navigate("Play", { screen: "UpcomingMatches" })}
                  style={styles.viewAllBtn}
                >
                  <Text style={styles.viewAllText}>ALL FIXTURES →</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.matchVersusRow}>
                {/* Home Team */}
                <View style={styles.versusTeam}>
                  <View style={styles.teamEmblem}>
                    <Text style={styles.teamEmblemText}>
                      {nextMatch.homeTeam.name.slice(0, 2).toUpperCase()}
                    </Text>
                  </View>
                  <Text variant="labelSm" color={colors.onSurface} numberOfLines={1}>
                    {nextMatch.homeTeam.name.toUpperCase()}
                  </Text>
                  <Text variant="caption" color={colors.onSurfaceVariant}>
                    ELO: {nextMatch.homeTeam.elo}
                  </Text>
                </View>

                {/* VS & Kickoff */}
                <View style={styles.vsBadge}>
                  <Text style={styles.vsText}>VS</Text>
                  <Text style={styles.vsKickoffText}>{nextMatch.algiersKickoffLabel}</Text>
                </View>

                {/* Away Team */}
                <View style={styles.versusTeam}>
                  <View style={[styles.teamEmblem, { borderColor: colors.secondaryContainer }]}>
                    <Text style={[styles.teamEmblemText, { color: colors.secondaryContainer }]}>
                      {nextMatch.awayTeam.name.slice(0, 2).toUpperCase()}
                    </Text>
                  </View>
                  <Text variant="labelSm" color={colors.onSurface} numberOfLines={1}>
                    {nextMatch.awayTeam.name.toUpperCase()}
                  </Text>
                  <Text variant="caption" color={colors.onSurfaceVariant}>
                    ELO: {nextMatch.awayTeam.elo}
                  </Text>
                </View>
              </View>

              {/* Location pill */}
              <View style={styles.locationPill}>
                <Icon name="map-pin" color={colors.onSurfaceVariant} size={15} />
                <Text variant="labelSm" color={colors.onSurfaceVariant} numberOfLines={1}>
                  {nextMatch.pitch.name.toUpperCase()}{" "}
                  <Text color={colors.onSurface}>({nextMatch.pitch.city.toUpperCase()})</Text>
                </Text>
              </View>
            </Card>
          </TouchableOpacity>
        ) : (
          /* Empty Next Match State */
          <Card style={styles.emptyMatchCard}>
            <View style={styles.emptyMatchHeader}>
              <Icon name="calendar" color={colors.primaryContainer} size={18} />
              <Text variant="labelSm" color={colors.primary} style={{ fontWeight: "700" }}>
                NO UPCOMING FIXTURES
              </Text>
            </View>
            <Text variant="caption" color={colors.onSurfaceVariant} style={{ marginTop: 4 }}>
              Your team has no scheduled matches yet. Challenge an opponent or set pitch availability!
            </Text>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                style={styles.findMatchBtn}
                onPress={() => nav.navigate("Play")}
                activeOpacity={0.8}
              >
                <Icon name="zap" size={14} color={colors.onPrimary} />
                <Text style={styles.findMatchBtnText}>FIND OPPONENT</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.allFixturesBtn}
                onPress={() => nav.navigate("Play", { screen: "UpcomingMatches" })}
                activeOpacity={0.8}
              >
                <Text style={styles.allFixturesBtnText}>VIEW FIXTURES</Text>
              </TouchableOpacity>
            </View>
          </Card>
        )}

        {/* PRIMARY CTA: PLAY / MATCHMAKING */}
        <Button
          label="PLAY / TROUVER UN MATCH"
          size="lg"
          glow
          onPress={() => nav.navigate("Play")}
          icon={<Icon name="zap" color={colors.onPrimary} size={20} />}
        />

        {/* STANDINGS BANNER CARD */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => nav.navigate("Teams", { screen: "Leaderboard" })}
        >
          <Card style={styles.standingsBannerCard}>
            <View style={styles.standingsBannerRow}>
              <View style={styles.trophyIconBox}>
                <Icon name="trophy" size={20} color={colors.primaryContainer} />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="titleS" color={colors.primary}>
                  ALGIERS COMPETITIVE STANDINGS
                </Text>
                <Text variant="caption" color={colors.onSurfaceVariant} style={{ marginTop: 2 }}>
                  Browse active teams, Elo ratings, and climb the Algiers leaderboards.
                </Text>
              </View>
              <Icon name="chevron-right" size={18} color={colors.primaryContainer} />
            </View>
          </Card>
        </TouchableOpacity>

        {/* RECOMMENDED OPPONENTS SECTION */}
        <View style={styles.sectionHeaderRow}>
          <Text variant="headlineMd" color={colors.primary}>
            RECOMMENDED OPPONENTS
          </Text>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => nav.navigate("Play")}
          >
            <Text style={styles.viewAllText}>EXPLORE →</Text>
          </TouchableOpacity>
        </View>

        {/* Recommendations list */}
        {recommendationsData?.items && recommendationsData.items.length > 0 ? (
          /* Real Matchmaking Recommendations from active availability */
          recommendationsData.items.map((rec: OpponentRecommendation) => {
            const oppRelInfo = getReliabilityBadgeInfo(rec.reliability);
            const emblem = rec.team.name.slice(0, 2).toUpperCase();

            return (
              <TouchableOpacity
                key={rec.availabilityId}
                activeOpacity={0.8}
                onPress={() => nav.navigate("Play")}
              >
                <Card style={styles.oppCard}>
                  <View style={styles.oppCardHeader}>
                    <View style={styles.oppEmblem}>
                      <Text style={styles.oppEmblemText}>{emblem}</Text>
                    </View>
                    <View style={styles.oppInfo}>
                      <Text variant="titleS" color={colors.primary} numberOfLines={1}>
                        {rec.team.name}
                      </Text>
                      <Text variant="caption" color={colors.onSurfaceVariant}>
                        {rec.distanceKm != null ? `${rec.distanceKm.toFixed(1)} KM · ` : ""}
                        MATCH SCORE {rec.score}/100
                      </Text>
                    </View>
                    {oppRelInfo.isNew ? (
                      <Badge label="NEW" tone="neutral" />
                    ) : (
                      <TrustSignalRing size={36} percentage={rec.reliability?.percentage ?? 100} />
                    )}
                  </View>
                  <View style={styles.oppFooter}>
                    <Badge label={`${rec.team.elo} ELO`} tone="neutral" />
                    <Badge label={rec.format.replace(/_/g, " ")} tone="win" />
                    <Text variant="caption" color={colors.onSurfaceVariant} style={styles.oppSlots}>
                      AVAILABLE NOW
                    </Text>
                  </View>
                </Card>
              </TouchableOpacity>
            );
          })
        ) : recommendedFromLeaderboard.length > 0 ? (
          /* Recommended opponents from Algiers Leaderboard */
          recommendedFromLeaderboard.map((opp: LeaderboardEntry) => {
            const oppRelInfo = getReliabilityBadgeInfo(opp.reliability);
            const emblem = opp.team.name.slice(0, 2).toUpperCase();

            return (
              <TouchableOpacity
                key={opp.team.id}
                activeOpacity={0.8}
                onPress={() => nav.navigate("Teams", { screen: "TeamDetail", params: { teamId: opp.team.id } })}
              >
                <Card style={styles.oppCard}>
                  <View style={styles.oppCardHeader}>
                    <View style={styles.oppEmblem}>
                      <Text style={styles.oppEmblemText}>{emblem}</Text>
                    </View>
                    <View style={styles.oppInfo}>
                      <Text variant="titleS" color={colors.primary} numberOfLines={1}>
                        {opp.team.name}
                      </Text>
                      <Text variant="caption" color={colors.onSurfaceVariant}>
                        #{opp.rank} ALGIERS · {opp.wins}W {opp.draws}D {opp.losses}L
                      </Text>
                    </View>
                    {oppRelInfo.isNew ? (
                      <Badge label="NEW" tone="neutral" />
                    ) : (
                      <TrustSignalRing size={36} percentage={opp.reliability?.percentage ?? 100} />
                    )}
                  </View>
                  <View style={styles.oppFooter}>
                    <Badge label={`${opp.rating} ELO`} tone="neutral" />
                    <Badge label={oppRelInfo.badgeText} tone={oppRelInfo.tone} />
                    <Text variant="caption" color={colors.onSurfaceVariant} style={styles.oppSlots}>
                      CHALLENGE TEAM →
                    </Text>
                  </View>
                </Card>
              </TouchableOpacity>
            );
          })
        ) : (
          /* Empty opponents state */
          <Card style={styles.emptyMatchCard}>
            <Text variant="titleS" color={colors.onSurface}>
              NO OPPONENTS FOUND
            </Text>
            <Text variant="caption" color={colors.onSurfaceVariant} style={{ marginTop: 4 }}>
              Set team pitch availability or invite opponent captains to enter the Algiers matchmaking pool.
            </Text>
          </Card>
        )}

        {/* Spacing at bottom for tab bar */}
        <View style={{ height: 24 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bgBase,
  },
  headerBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  headerProfile: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  headerSubtitle: {
    fontFamily: fontFamily.stats,
    fontSize: 10,
    color: colors.onSurfaceVariant,
    letterSpacing: 1,
  },
  headerTitle: {
    fontFamily: fontFamily.display,
    fontSize: 18,
    color: colors.primary,
    letterSpacing: 0.5,
  },
  leaderboardHeaderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceContainerHighest,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  leaderboardHeaderBtnText: {
    fontFamily: fontFamily.headline,
    fontSize: 10,
    color: colors.primaryContainer,
    letterSpacing: 0.8,
  },
  scrollContent: {
    padding: spacing.md,
    gap: spacing.md,
  },
  actionBannerCard: {
    backgroundColor: colors.surfaceContainer,
    borderRadius: radii.md,
    padding: spacing.sm,
    borderLeftWidth: 4,
    borderLeftColor: colors.primaryContainer,
  },
  actionBannerTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  actionIconBox: {
    marginTop: 2,
  },
  actionBannerTitle: {
    fontFamily: fontFamily.headline,
    letterSpacing: 0.5,
  },
  noTeamCard: {
    gap: spacing.md,
    borderRadius: radii.md,
  },
  noTeamHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  noTeamActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  teamCard: {
    gap: spacing.md,
  },
  teamCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  headerBadgesCol: {
    alignItems: "flex-end",
    gap: 4,
  },
  rankPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(195, 244, 0, 0.12)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.sm,
    alignSelf: "flex-start",
    marginTop: 4,
    borderWidth: 1,
    borderColor: "rgba(195, 244, 0, 0.3)",
  },
  roleBadge: {
    backgroundColor: "rgba(195, 244, 0, 0.15)",
    borderWidth: 1,
    borderColor: colors.primaryContainer,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  roleBadgeText: {
    fontFamily: fontFamily.headline,
    fontSize: 10,
    color: colors.primaryContainer,
    letterSpacing: 1,
  },
  teamCardBottom: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  eloContainer: {
    flex: 1.2,
  },
  movementBox: {
    marginTop: 4,
    gap: 2,
  },
  movementRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  movementNumber: {
    fontFamily: fontFamily.stats,
    fontSize: 15,
    color: colors.primary,
  },
  movementArrow: {
    fontFamily: fontFamily.body,
    fontSize: 13,
    color: colors.textMuted,
  },
  baseEloText: {
    fontFamily: fontFamily.stats,
    fontSize: 18,
    color: colors.primary,
    fontWeight: "700",
  },
  recordCol: {
    flex: 1,
    alignItems: "flex-end",
    gap: 2,
  },
  recordNumbers: {
    fontFamily: fontFamily.stats,
    fontSize: 13,
    color: colors.primary,
    fontWeight: "700",
  },
  teamCardFooterLink: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: 6,
    alignItems: "center",
  },
  teamCardFooterText: {
    fontFamily: fontFamily.headline,
    fontSize: 11,
    color: colors.primaryContainer,
    letterSpacing: 0.5,
  },
  matchCard: {
    gap: spacing.sm,
    padding: spacing.md,
  },
  matchCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  matchBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  viewAllBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: colors.surfaceContainerHighest,
    borderRadius: radii.sm,
  },
  viewAllText: {
    fontFamily: fontFamily.headline,
    fontSize: 10,
    color: colors.primaryContainer,
    letterSpacing: 0.5,
  },
  matchVersusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.xs,
  },
  versusTeam: {
    flex: 1,
    alignItems: "center",
    gap: 4,
  },
  teamEmblem: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceContainerHighest,
    borderWidth: 1.5,
    borderColor: colors.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  teamEmblemText: {
    fontFamily: fontFamily.display,
    fontSize: 16,
    color: colors.primaryContainer,
  },
  vsBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: colors.surfaceContainerHighest,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: "center",
  },
  vsText: {
    fontFamily: fontFamily.headline,
    fontSize: 12,
    color: colors.onSurfaceVariant,
    letterSpacing: 1,
  },
  vsKickoffText: {
    fontFamily: fontFamily.stats,
    fontSize: 11,
    color: colors.primaryContainer,
    fontWeight: "700",
  },
  locationPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.surfaceContainerHigh,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.sm,
  },
  emptyMatchCard: {
    padding: spacing.md,
    gap: spacing.xs,
  },
  emptyMatchHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  findMatchBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.primaryContainer,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  findMatchBtnText: {
    fontFamily: fontFamily.headline,
    fontSize: 11,
    color: colors.onPrimary,
    letterSpacing: 0.5,
  },
  allFixturesBtn: {
    backgroundColor: colors.surfaceContainerHighest,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.sm,
    justifyContent: "center",
  },
  allFixturesBtnText: {
    fontFamily: fontFamily.headline,
    fontSize: 11,
    color: colors.onSurface,
    letterSpacing: 0.5,
  },
  standingsBannerCard: {
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  standingsBannerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  trophyIconBox: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    backgroundColor: "rgba(195, 244, 0, 0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: spacing.xs,
  },
  oppCard: {
    gap: spacing.sm,
    padding: spacing.md,
  },
  oppCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  oppEmblem: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceContainerHighest,
    borderWidth: 1.5,
    borderColor: colors.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  oppEmblemText: {
    fontFamily: fontFamily.display,
    fontSize: 15,
    color: colors.primaryContainer,
  },
  oppInfo: {
    flex: 1,
    gap: 2,
  },
  oppFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: spacing.xs,
  },
  oppSlots: {
    marginLeft: "auto",
    fontFamily: fontFamily.stats,
    fontSize: 10,
    letterSpacing: 0.5,
  },
});
