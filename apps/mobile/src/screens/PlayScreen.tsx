import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import type {
  LeaderboardEntry,
  OpponentRecommendation,
  PaginatedLeaderboard,
  PaginatedRecommendations,
  Pitch,
  TeamAvailability,
} from "@footconnect/shared";
import { colors, spacing, radii } from "@footconnect/ui";
import {
  Badge,
  Button,
  Card,
  Icon,
  Text,
  TrustSignalRing,
} from "../components/legacy";
import { PitchCard, PitchDetailModal } from "../components/pitch";
import { useAuth } from "../lib/auth-context";
import { api } from "../lib/api";
import { fontFamily } from "../theme/fonts";
import { getReliabilityBadgeInfo } from "../lib/competition-ui";
import type { PlayStackParamList } from "../navigation";

const FORMATS = ["5v5", "7v7", "11v11"] as const;
const DATES = ["Today", "Tomorrow", "This Week"] as const;

export function PlayScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<PlayStackParamList, "PlayHome">>();
  const { user } = useAuth();
  const [selectedFormat, setSelectedFormat] = useState<string>("5v5");
  const [selectedDate, setSelectedDate] = useState<string>("Today");
  const [activeTab, setActiveTab] = useState<"matches" | "pitches">("matches");
  const [selectedPitch, setSelectedPitch] = useState<Pitch | null>(null);

  const formatMap: Record<string, "FIVE_A_SIDE" | "SEVEN_A_SIDE" | "ELEVEN_A_SIDE"> = {
    "5v5": "FIVE_A_SIDE",
    "7v7": "SEVEN_A_SIDE",
    "11v11": "ELEVEN_A_SIDE",
  };

  const {
    data: pitches,
    isLoading: isPitchesLoading,
    refetch: refetchPitches,
    isRefetching: isPitchesRefetching,
  } = useQuery<Pitch[]>({
    queryKey: ["pitches-discovery", selectedFormat],
    queryFn: () => api.getPitches({ format: formatMap[selectedFormat] }),
  });

  // Query user's teams to determine active team
  const { data: teams } = useQuery({
    queryKey: ["myTeams"],
    queryFn: () => api.getMyTeams(),
  });
  const activeTeam = teams && teams.length > 0 ? teams[0] : null;

  // Query user's active availability windows
  const {
    data: myAvailabilities,
    refetch: refetchAvailabilities,
  } = useQuery<TeamAvailability[]>({
    queryKey: ["myAvailability"],
    queryFn: () => api.getMyAvailability(),
    enabled: !!activeTeam?.id,
  });
  const activeAvailability =
    myAvailabilities && myAvailabilities.length > 0 ? myAvailabilities[0] : null;

  // Query matchmaking recommendations if availability exists
  const {
    data: recommendationsData,
    isLoading: isLoadingRecommendations,
    refetch: refetchRecommendations,
    isRefetching: isRefetchingRecommendations,
  } = useQuery<PaginatedRecommendations>({
    queryKey: ["recommendations", activeAvailability?.id],
    queryFn: () =>
      api.getRecommendations(activeAvailability!.id, { page: 1, pageSize: 10 }),
    enabled: !!activeAvailability?.id,
  });

  // Query real Algiers leaderboard teams for discovery
  const {
    data: leaderboardData,
    isLoading: isLoadingLeaderboard,
    refetch: refetchLeaderboard,
    isRefetching: isRefetchingLeaderboard,
  } = useQuery<PaginatedLeaderboard>({
    queryKey: ["leaderboard", "algiers"],
    queryFn: () => api.getLeaderboard({ area: "algiers", page: 1, pageSize: 25 }),
  });

  const isRefreshingAll =
    isPitchesRefetching ||
    isRefetchingRecommendations ||
    isRefetchingLeaderboard;

  const onRefreshAll = async () => {
    await Promise.all([
      refetchPitches(),
      refetchAvailabilities(),
      activeAvailability ? refetchRecommendations() : Promise.resolve(),
      refetchLeaderboard(),
    ]);
  };

  const realRecommendations = recommendationsData?.items ?? [];
  const realLeaderboardTeams = (leaderboardData?.items ?? []).filter(
    (item) => item.team.id !== activeTeam?.id,
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* Top App Bar Header */}
      <View style={styles.headerBar}>
        <Text variant="headlineLgMobile" color={colors.primaryContainer} style={styles.headerTitle}>
          FIND MATCH
        </Text>
        <TouchableOpacity
          style={styles.headerIconBtn}
          activeOpacity={0.7}
          onPress={() => (navigation as any).getParent()?.navigate("Notifications") ?? (navigation as any).navigate("Notifications")}
          accessibilityRole="button"
          accessibilityLabel="Notifications"
        >
          <Icon name="bell" color={colors.onSurfaceVariant} size={22} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshingAll}
            onRefresh={onRefreshAll}
            tintColor={colors.primaryContainer}
          />
        }
      >
        {/* Upcoming Fixtures Entry Point */}
        <Card style={styles.matchmakingBannerCard}>
          <View style={styles.matchmakingBannerLeft}>
            <View style={styles.matchmakingIconWrap}>
              <Icon name="trophy" size={20} color={colors.primaryContainer} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="titleS" color={colors.primary}>
                UPCOMING FIXTURES
              </Text>
              <Text variant="caption" color={colors.onSurfaceVariant}>
                View confirmed fixtures, pitch logistics, and team lineups.
              </Text>
            </View>
          </View>
          <Button
            label="View Scheduled Fixtures"
            size="sm"
            onPress={() => navigation.navigate("UpcomingMatches")}
            style={{ marginTop: 8 }}
          />
        </Card>

        {/* Looking For Match / Availability Entry Point */}
        <Card style={styles.matchmakingBannerCard}>
          <View style={styles.matchmakingBannerLeft}>
            <View style={styles.matchmakingIconWrap}>
              <Icon name="calendar" size={20} color={colors.primaryContainer} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="titleS" color={colors.primary}>
                LOOKING FOR MATCH
              </Text>
              <Text variant="caption" color={colors.onSurfaceVariant}>
                Set team availability and find matching opponents in Algiers.
              </Text>
            </View>
          </View>
          <Button
            label="Team Availability & Windows"
            size="sm"
            variant="secondary"
            onPress={() => navigation.navigate("LookingForMatchList")}
            style={{ marginTop: 8 }}
          />
        </Card>

        <Card style={styles.challengeInboxCard}>
          <View style={{ gap: 2 }}>
            <Text variant="titleS" color={colors.primary}>
              MATCH CHALLENGES
            </Text>
            <Text variant="caption" color={colors.onSurfaceVariant}>
              Review received challenges and track the ones your team sent.
            </Text>
          </View>
          <View style={styles.challengeInboxActions}>
            <Button
              label="Received"
              size="sm"
              variant="secondary"
              onPress={() => navigation.navigate("Challenges", { tab: "received" })}
              style={styles.challengeInboxAction}
            />
            <Button
              label="Sent"
              size="sm"
              onPress={() => navigation.navigate("Challenges", { tab: "sent" })}
              style={styles.challengeInboxAction}
            />
          </View>
        </Card>

        {/* Filter Bar */}
        <Card style={styles.filterCard}>
          <View style={styles.filterHeader}>
            <View style={styles.filterTitleRow}>
              <Icon name="sliders" color={colors.outline} size={16} />
              <Text variant="labelSm" color={colors.onSurfaceVariant}>
                FILTERS:
              </Text>
            </View>
            <View style={styles.distanceBadge}>
              <Icon name="map-pin" color={colors.outline} size={14} />
              <Text style={styles.distanceText}>MAX 5km</Text>
            </View>
          </View>

          {/* Format selector */}
          <View style={styles.chipRow}>
            {FORMATS.map((f) => (
              <TouchableOpacity
                key={f}
                style={[styles.ghostChip, selectedFormat === f && styles.ghostChipActive]}
                onPress={() => setSelectedFormat(f)}
                activeOpacity={0.7}
              >
                <Text
                  variant="labelSm"
                  color={selectedFormat === f ? colors.primaryContainer : colors.onSurfaceVariant}
                  style={selectedFormat === f ? styles.chipTextActive : undefined}
                >
                  {f.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Date selector */}
          <View style={styles.chipRow}>
            {DATES.map((d) => (
              <TouchableOpacity
                key={d}
                style={[styles.ghostChip, selectedDate === d && styles.ghostChipActive]}
                onPress={() => setSelectedDate(d)}
                activeOpacity={0.7}
              >
                <Text
                  variant="labelSm"
                  color={selectedDate === d ? colors.primaryContainer : colors.onSurfaceVariant}
                  style={selectedDate === d ? styles.chipTextActive : undefined}
                >
                  {d.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </Card>

        {/* Discovery Tab Navigation: Matches vs Pitches */}
        <View style={styles.segmentContainer}>
          <TouchableOpacity
            style={[styles.segmentBtn, activeTab === "matches" && styles.segmentBtnActive]}
            activeOpacity={0.8}
            onPress={() => setActiveTab("matches")}
          >
            <Icon
              name="zap"
              size={16}
              color={activeTab === "matches" ? colors.onPrimary : colors.onSurfaceVariant}
            />
            <Text
              variant="labelSm"
              color={activeTab === "matches" ? colors.onPrimary : colors.onSurfaceVariant}
              style={{ fontWeight: "700" }}
            >
              Opponents
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.segmentBtn, activeTab === "pitches" && styles.segmentBtnActive]}
            activeOpacity={0.8}
            onPress={() => setActiveTab("pitches")}
          >
            <Icon
              name="map-pin"
              size={16}
              color={activeTab === "pitches" ? colors.onPrimary : colors.onSurfaceVariant}
            />
            <Text
              variant="labelSm"
              color={activeTab === "pitches" ? colors.onPrimary : colors.onSurfaceVariant}
              style={{ fontWeight: "700" }}
            >
              Pitches ({pitches?.length ?? 0})
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === "pitches" ? (
          <View style={styles.pitchesContainer}>
            {isPitchesLoading ? (
              <ActivityIndicator
                size="large"
                color={colors.primaryContainer}
                style={{ marginVertical: 32 }}
              />
            ) : (
              pitches?.map((pitch) => (
                <PitchCard
                  key={pitch.id}
                  pitch={pitch}
                  onPress={() => setSelectedPitch(pitch)}
                />
              ))
            )}
          </View>
        ) : (
          /* Match Discovery List */
          <View style={styles.oppList}>
            {isLoadingRecommendations || isLoadingLeaderboard ? (
              <ActivityIndicator
                size="large"
                color={colors.primaryContainer}
                style={{ marginVertical: 32 }}
              />
            ) : realRecommendations.length > 0 ? (
              realRecommendations.map((rec) => {
                const opp = rec.team;
                const emblem = opp.name.slice(0, 2).toUpperCase();
                const relInfo = getReliabilityBadgeInfo(rec.reliability);

                return (
                  <Card key={rec.availabilityId} style={styles.oppCard}>
                    <View style={styles.oppCardHeader}>
                      <View style={styles.oppEmblem}>
                        <Text style={styles.oppEmblemText}>{emblem}</Text>
                      </View>
                      <View style={styles.oppInfo}>
                        <Text variant="titleS" color={colors.primary} numberOfLines={1}>
                          {opp.name}
                        </Text>
                        <Text variant="caption" color={colors.onSurfaceVariant}>
                          MATCH SCORE: {rec.score} · {rec.distanceKm.toFixed(1)} KM
                        </Text>
                      </View>
                      <TrustSignalRing size={36} percentage={rec.reliability?.percentage ?? 100} />
                    </View>

                    <View style={styles.oppDetails}>
                      <View style={styles.oppDetailRow}>
                        <Icon name="calendar" color={colors.primaryContainer} size={14} />
                        <Text variant="caption" color={colors.onSurface}>
                          {rec.overlappingWindow.durationMinutes} MIN OVERLAP WINDOW
                        </Text>
                      </View>
                      <View style={styles.oppDetailRow}>
                        <Icon name="map-pin" color={colors.onSurfaceVariant} size={14} />
                        <Text variant="caption" color={colors.onSurfaceVariant}>
                          ALGIERS REGION
                        </Text>
                      </View>
                    </View>

                    <View style={styles.oppFooter}>
                      <Badge label={`${opp.elo} ELO`} tone="neutral" />
                      <Badge label={rec.format} tone="win" />
                      <Button
                        label="CHALLENGE"
                        size="sm"
                        glow
                        onPress={() => {
                          if (activeAvailability) {
                            navigation.navigate("SendChallengeConfirmation", {
                              challengerAvailability: activeAvailability,
                              recommendation: rec,
                            });
                          } else {
                            navigation.navigate("LookingForMatchEditor");
                          }
                        }}
                        style={styles.challengeBtn}
                      />
                    </View>
                  </Card>
                );
              })
            ) : realLeaderboardTeams.length > 0 ? (
              realLeaderboardTeams.map((entry: LeaderboardEntry) => {
                const team = entry.team;
                const emblem = team.name.slice(0, 2).toUpperCase();
                const relInfo = getReliabilityBadgeInfo(entry.reliability);

                return (
                  <Card key={team.id} style={styles.oppCard}>
                    <View style={styles.oppCardHeader}>
                      <View style={styles.oppEmblem}>
                        <Text style={styles.oppEmblemText}>{emblem}</Text>
                      </View>
                      <View style={styles.oppInfo}>
                        <Text variant="titleS" color={colors.primary} numberOfLines={1}>
                          {team.name}
                        </Text>
                        <Text variant="caption" color={colors.onSurfaceVariant}>
                          #{entry.rank} ALGIERS · {entry.wins}W {entry.draws}D {entry.losses}L
                        </Text>
                      </View>
                      {relInfo.isNew ? (
                        <Badge label="NEW" tone="neutral" />
                      ) : (
                        <TrustSignalRing size={36} percentage={entry.reliability?.percentage ?? 100} />
                      )}
                    </View>

                    <View style={styles.oppFooter}>
                      <Badge label={`${entry.rating} ELO`} tone="neutral" />
                      <Badge label={relInfo.badgeText} tone={relInfo.tone} />
                      <Button
                        label="CHALLENGE"
                        size="sm"
                        glow
                        onPress={() => {
                          if (activeAvailability) {
                            navigation.navigate("RecommendedOpponents", {
                              availabilityId: activeAvailability.id,
                              teamName: activeTeam?.name,
                              teamId: activeTeam?.id,
                              availability: activeAvailability,
                            });
                          } else {
                            navigation.navigate("LookingForMatchEditor", {
                              teamId: activeTeam?.id,
                            });
                          }
                        }}
                        style={styles.challengeBtn}
                      />
                    </View>
                  </Card>
                );
              })
            ) : (
              <Card style={styles.emptyMatchCard}>
                <Text variant="titleS" color={colors.onSurface}>
                  NO OPPONENTS FOUND
                </Text>
                <Text variant="caption" color={colors.onSurfaceVariant} style={{ marginTop: 4 }}>
                  Set team pitch availability or invite opponent captains to enter the Algiers matchmaking pool.
                </Text>
                <Button
                  label="Set Team Availability"
                  size="sm"
                  onPress={() => navigation.navigate("LookingForMatchEditor")}
                  style={{ marginTop: 12 }}
                />
              </Card>
            )}
          </View>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Pitch Detail Modal for pitch preview */}
      <PitchDetailModal
        pitch={selectedPitch}
        visible={!!selectedPitch}
        onClose={() => setSelectedPitch(null)}
      />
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
  headerTitle: {
    fontFamily: fontFamily.display,
    fontSize: 22,
    letterSpacing: 1,
  },
  headerIconBtn: {
    padding: spacing.xs,
  },
  scrollContent: {
    padding: spacing.md,
    gap: spacing.md,
  },
  matchmakingBannerCard: {
    padding: spacing.md,
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  matchmakingBannerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  matchmakingIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceContainerHighest,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  challengeInboxCard: {
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  challengeInboxActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  challengeInboxAction: {
    flex: 1,
  },
  filterCard: {
    gap: spacing.sm,
    padding: spacing.md,
  },
  filterHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  filterTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  distanceBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.surfaceContainerHighest,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.sm,
  },
  distanceText: {
    fontFamily: fontFamily.stats,
    fontSize: 10,
    color: colors.primaryContainer,
    fontWeight: "700",
  },
  chipRow: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  ghostChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.surfaceContainerLowest,
  },
  ghostChipActive: {
    borderColor: colors.primaryContainer,
    backgroundColor: "rgba(195, 244, 0, 0.1)",
  },
  chipTextActive: {
    fontWeight: "700",
  },
  segmentContainer: {
    flexDirection: "row",
    backgroundColor: colors.surfaceContainerHigh,
    padding: 4,
    borderRadius: radii.md,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  segmentBtnActive: {
    backgroundColor: colors.primaryContainer,
  },
  pitchesContainer: {
    gap: spacing.md,
  },
  oppList: {
    gap: spacing.md,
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
  oppDetails: {
    gap: 4,
    backgroundColor: colors.surfaceContainerLowest,
    padding: spacing.sm,
    borderRadius: radii.sm,
  },
  oppDetailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  oppFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: spacing.xs,
  },
  challengeBtn: {
    marginLeft: "auto",
  },
  emptyMatchCard: {
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: radii.md,
  },
});
