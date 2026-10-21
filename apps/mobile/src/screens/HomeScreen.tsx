import { ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import type { PaginatedMatches } from "@footconnect/shared";
import { colors, spacing, radii } from "@footconnect/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EloStat,
  Icon,
  Text,
  TrustSignalRing,
} from "../components/ui";
import { fontFamily } from "../theme/fonts";

export function HomeScreen() {
  const { user } = useAuth();
  const nav = useNavigation<any>();
  const { data: teams } = useQuery({ queryKey: ["myTeams"], queryFn: () => api.getMyTeams() });

  // Query next real upcoming fixture
  const {
    data: upcomingMatchesData,
    isLoading: isLoadingMatches,
  } = useQuery<PaginatedMatches>({
    queryKey: ["my-matches", "upcoming", "next"],
    queryFn: () => api.getMyMatches({ page: 1, pageSize: 1, state: "upcoming" }),
  });

  // Query Viewer Action Queue for Captain Outcome Reviews
  const { data: actionQueue } = useQuery({
    queryKey: ["viewer-action-queue"],
    queryFn: () => api.getViewerActionQueue(),
    refetchInterval: 15000,
  });

  const nextMatch = upcomingMatchesData?.items?.[0] ?? null;

  const activeTeam = teams && teams.length > 0 ? teams[0] : null;
  const firstName = user?.displayName ? user.displayName.toUpperCase() : "YACINE";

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
        <TouchableOpacity style={styles.headerIconBtn} activeOpacity={0.7}>
          <Icon name="bell" color={colors.onSurfaceVariant} size={22} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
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

        {/* Team Stats Card - Elite Tier */}
        <Card elite glow padded style={styles.teamCard}>
          <View style={styles.teamCardTop}>
            <View>
              <Text variant="headlineLgMobile" color={colors.primary}>
                {activeTeam ? activeTeam.name.toUpperCase() : "EL KHELIJ FC"}
              </Text>
              <Text variant="labelSm" color={colors.onSurfaceVariant}>
                #14 ALGER CENTRAL
              </Text>
            </View>
            <View style={styles.roleBadge}>
              <Text style={styles.roleBadgeText}>CAPTAIN</Text>
            </View>
          </View>

          <View style={styles.teamCardBottom}>
            {/* Horizontal Elo Indicator */}
            <View style={styles.eloContainer}>
              <EloStat
                elo={activeTeam?.skillRating ?? 1316}
                delta={24}
                newElo={(activeTeam?.skillRating ?? 1316) + 24}
                horizontal
              />
            </View>

            {/* Trust Signal Sportsmanship Stars */}
            <View style={styles.starsRow}>
              {[1, 2, 3, 4].map((i) => (
                <Icon key={i} name="star" color={colors.primaryContainer} size={15} />
              ))}
              <Icon name="star" color={colors.surfaceVariant} size={15} />
            </View>
          </View>
        </Card>

        {/* Next Match Card Section */}
        {isLoadingMatches ? (
          <Card style={styles.matchCard}>
            <ActivityIndicator size="small" color={colors.primaryContainer} />
            <Text variant="caption" color={colors.onSurfaceVariant} style={{ textAlign: "center", marginTop: 6 }}>
              Checking upcoming fixtures...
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
                  onPress={() =>
                    nav.navigate("Play", { screen: "UpcomingMatches" })
                  }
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
                  {nextMatch.pitch.name.toUpperCase()} <Text color={colors.onSurface}>({nextMatch.pitch.city.toUpperCase()})</Text>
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
              Your squad has no scheduled matches yet. Challenge an opponent or set pitch availability!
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

        {/* Primary CTA */}
        <Button
          label="PLAY / TROUVER UN MATCH"
          size="lg"
          glow
          onPress={() => nav.navigate("Play")}
          icon={<Icon name="zap" color={colors.onPrimary} size={20} />}
        />

        {/* Recommended Opponents Section */}
        <View style={styles.sectionHeaderRow}>
          <Text variant="headlineMd" color={colors.primary}>
            RECOMMENDED OPPONENTS
          </Text>
          <TouchableOpacity activeOpacity={0.7}>
            <Icon name="sliders" color={colors.onSurfaceVariant} size={18} />
          </TouchableOpacity>
        </View>

        {/* Opponent 1: Kouba Knights */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => nav.navigate("Play")}
        >
          <Card style={styles.oppCard}>
            <View style={styles.oppCardHeader}>
              <View style={styles.oppEmblem}>
                <Text style={styles.oppEmblemText}>KK</Text>
              </View>
              <View style={styles.oppInfo}>
                <Text variant="titleS" color={colors.primary}>
                  KOUBA KNIGHTS
                </Text>
                <Text variant="caption" color={colors.onSurfaceVariant}>
                  #8 KOUBA · 8.4 KM
                </Text>
              </View>
              <TrustSignalRing size={36} percentage={92} />
            </View>
            <View style={styles.oppFooter}>
              <Badge label="1340 ELO" tone="neutral" />
              <Badge label="5V5 & 7V7" tone="win" />
              <Text variant="caption" color={colors.onSurfaceVariant} style={styles.oppSlots}>
                3 SLOTS DISPO
              </Text>
            </View>
          </Card>
        </TouchableOpacity>

        {/* Opponent 2: Bab El Oued Warriors */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => nav.navigate("Play")}
        >
          <Card style={styles.oppCard}>
            <View style={styles.oppCardHeader}>
              <View style={[styles.oppEmblem, { borderColor: colors.secondaryContainer }]}>
                <Text style={[styles.oppEmblemText, { color: colors.secondaryContainer }]}>BW</Text>
              </View>
              <View style={styles.oppInfo}>
                <Text variant="titleS" color={colors.primary}>
                  BAB EL OUED WARRIORS
                </Text>
                <Text variant="caption" color={colors.onSurfaceVariant}>
                  #3 BAB EL OUED · 12.1 KM
                </Text>
              </View>
              <TrustSignalRing size={36} percentage={88} />
            </View>
            <View style={styles.oppFooter}>
              <Badge label="1410 ELO" tone="neutral" />
              <Badge label="7V7 ONLY" tone="win" />
              <Text variant="caption" color={colors.onSurfaceVariant} style={styles.oppSlots}>
                CE SOIR 22:00
              </Text>
            </View>
          </Card>
        </TouchableOpacity>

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
  headerIconBtn: {
    padding: spacing.xs,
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
  teamCard: {
    gap: spacing.md,
  },
  teamCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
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
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: spacing.sm,
  },
  eloContainer: {
    flex: 1,
  },
  starsRow: {
    flexDirection: "row",
    gap: 3,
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
