import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { PlayerCard as SharedPlayerCard } from "@footconnect/shared";
import { colors, radii, spacing } from "@footconnect/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { LineupEditor } from "../components/team/LineupEditor";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Icon,
  Input,
  Text,
} from "../components/ui";
import {
  formatRatingMovement,
  formatVerificationMethod,
  getReliabilityBadgeInfo,
} from "../lib/competition-ui";
import { isCaptainMember, summarizeTeamDetail } from "../lib/team-summary";
import { fontFamily } from "../theme/fonts";
import type { TeamsStackParamList } from "../navigation";

type Props = NativeStackScreenProps<TeamsStackParamList, "TeamDetail">;
type TabKey = "roster" | "history" | "tactics" | "settings";

export function TeamDetailScreen({ route, navigation }: Props) {
  const { teamId } = route.params;
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<TabKey>("roster");
  const [email, setEmail] = useState("");
  const [inviteMsg, setInviteMsg] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );
  const [transferTarget, setTransferTarget] = useState<SharedPlayerCard | null>(null);

  const {
    data: team,
    isLoading,
    error: teamError,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ["team", teamId],
    queryFn: () => api.getTeam(teamId),
  });

  const {
    data: ratingHistoryData,
    isLoading: isLoadingHistory,
    error: historyError,
    refetch: refetchHistory,
  } = useQuery({
    queryKey: ["teamRatingHistory", teamId],
    queryFn: () => api.getTeamRatingHistory(teamId, { page: 1, pageSize: 20 }),
  });

  // Invite player mutation
  const invite = useMutation({
    mutationFn: () => api.inviteToTeam(teamId, email.trim()),
    onSuccess: () => {
      setEmail("");
      setInviteMsg({ type: "success", text: "Invitation sent successfully! ✨" });
    },
    onError: (err: any) => {
      setInviteMsg({
        type: "error",
        text: err?.message ?? "Could not send invitation to that email.",
      });
    },
  });

  // Transfer captaincy mutation
  const transferCaptain = useMutation({
    mutationFn: (newCaptainUserId: string) =>
      api.transferTeamCaptain(teamId, { newCaptainUserId }),
    onSuccess: () => {
      setTransferTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["team", teamId] });
      void queryClient.invalidateQueries({ queryKey: ["myTeams"] });
      Alert.alert("Success", "Captaincy has been transferred successfully.");
    },
    onError: (err: any) => {
      Alert.alert("Transfer Failed", err?.message ?? "Could not transfer captaincy.");
    },
  });

  // Remove member mutation
  const removeMember = useMutation({
    mutationFn: (targetUserId: string) => api.removeTeamMember(teamId, targetUserId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["team", teamId] });
      void queryClient.invalidateQueries({ queryKey: ["myTeams"] });
      void queryClient.invalidateQueries({ queryKey: ["teamLineups", teamId] });
    },
    onError: (err: any) => {
      Alert.alert("Removal Failed", err?.message ?? "Could not remove member.");
    },
  });

  // Leave team mutation
  const leave = useMutation({
    mutationFn: () => api.leaveTeam(teamId, user!.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["myTeams"] });
      navigation.navigate("TeamsList");
    },
    onError: (err: any) => {
      Alert.alert("Failed to Leave", err?.message ?? "Could not leave team.");
    },
  });

  // Archive team mutation
  const archiveTeam = useMutation({
    mutationFn: () => api.archiveTeam(teamId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["team", teamId] });
      void queryClient.invalidateQueries({ queryKey: ["myTeams"] });
      Alert.alert("Team Archived", "Your team has been archived.");
    },
    onError: (err: any) => {
      Alert.alert("Archive Failed", err?.message ?? "Could not archive team.");
    },
  });

  // Reactivate team mutation
  const reactivateTeam = useMutation({
    mutationFn: () => api.reactivateTeam(teamId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["team", teamId] });
      void queryClient.invalidateQueries({ queryKey: ["myTeams"] });
      Alert.alert("Team Reactivated", "Your team is now active.");
    },
    onError: (err: any) => {
      Alert.alert("Reactivation Failed", err?.message ?? "Could not reactivate team.");
    },
  });

  if (teamError && !team) {
    return (
      <View style={[styles.screen, styles.center, { padding: spacing.gutter }]}>
        <Icon name="alert-triangle" size={28} color={colors.danger} />
        <Text variant="titleS" color={colors.danger} style={{ marginTop: 8 }}>
          Could not load this team
        </Text>
        <Text variant="caption" color={colors.textSecondary} style={{ textAlign: "center", marginTop: 4 }}>
          {teamError instanceof Error ? teamError.message : "Network error"}
        </Text>
        <Button label="Try again" size="sm" onPress={() => void refetch()} style={{ marginTop: spacing.sm }} />
      </View>
    );
  }

  if (isLoading || !team) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator color={colors.brand} size="large" />
        <Text variant="caption" color={colors.textSecondary} style={{ marginTop: 8 }}>
          Loading team.
        </Text>
      </View>
    );
  }

  const summary = summarizeTeamDetail(team, user?.id);
  const isCaptain = summary.canManage;
  const isArchived = summary.isArchived;

  const competitive = team.competitive ?? {
    rating: team.skillRating ?? 1000,
    matchesPlayed: (team.wins ?? 0) + (team.losses ?? 0),
    wins: team.wins ?? 0,
    draws: 0,
    losses: team.losses ?? 0,
  };
  const relInfo = getReliabilityBadgeInfo(team.reliability);

  const handleConfirmLeave = () => {
    if (isCaptain && team.members.length > 1) {
      Alert.alert(
        "Captain Cannot Leave Directly",
        "As team captain, please transfer captaincy to another member before leaving, or archive the team.",
        [{ text: "OK" }],
      );
      return;
    }

    Alert.alert("Leave Team", `Are you sure you want to leave ${team.name}?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Leave", style: "destructive", onPress: () => leave.mutate() },
    ]);
  };

  const handleConfirmRemove = (targetUserId: string, targetName: string) => {
    Alert.alert("Remove Member", `Remove ${targetName} from the team?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => removeMember.mutate(targetUserId) },
    ]);
  };

  const handleConfirmTransfer = (target: SharedPlayerCard) => {
    Alert.alert(
      "Transfer Captaincy",
      `Are you sure you want to transfer captaincy to ${target.displayName}? You will become a regular member.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Transfer",
          style: "destructive",
          onPress: () => transferCaptain.mutate(target.userId),
        },
      ],
    );
  };

  const handleConfirmArchive = () => {
    Alert.alert(
      "Archive Team",
      "Archived teams cannot receive match challenges or publish pitch availability. You can reactivate anytime.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Archive Team", style: "destructive", onPress: () => archiveTeam.mutate() },
      ],
    );
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          tintColor={colors.brand}
        />
      }
    >
      {/* Archived Notice Banner */}
      {isArchived && (
        <View style={styles.archivedBanner}>
          <Icon name="archive" size={18} color={colors.warning} />
          <View style={{ flex: 1 }}>
            <Text variant="titleS" color={colors.warning}>
              Team Archived
            </Text>
            <Text variant="caption" color={colors.textSecondary}>
              This team is currently archived and inactive for matchmaking.
            </Text>
          </View>
        </View>
      )}

      {/* Team Header Card */}
      <Card glow={!isArchived} padded style={styles.headerCard}>
        <View style={styles.headerTopRow}>
          <View style={{ flex: 1 }}>
            <Text variant="titleL">{team.name}</Text>
            <Text variant="bodySmall" color={colors.textSecondary} style={{ marginTop: 2 }}>
              {summary.playersLabel} · Established{" "}
              {new Date(team.createdAt).getFullYear()}
            </Text>
          </View>
          <Badge label={summary.positionLabel} tone={isCaptain ? "brand" : "neutral"} />
        </View>

        {/* Standing: rating, reliability, record */}
        <View style={styles.statsBanner}>
          <View style={styles.eloBadge}>
            <Text style={styles.eloLabel}>{summary.rating.isRated ? "RATING" : "STANDING"}</Text>
            <Text style={styles.eloNumber}>{summary.rating.label}</Text>
          </View>
          <View style={styles.standingText}>
            <Text variant="bodySmall">Reliability: {relInfo.label}</Text>
            <Text variant="caption" color={colors.textSecondary}>
              {relInfo.isNew ? "No resolved Bookings yet" : relInfo.description}
            </Text>
            <Text variant="caption" color={colors.textSecondary}>
              Record {summary.record}
            </Text>
          </View>
        </View>

        {/* Algiers Standings Link */}
        <TouchableOpacity
          style={styles.leaderboardLinkRow}
          onPress={() => navigation.navigate("Leaderboard")}
          activeOpacity={0.7}
        >
          <Icon name="trophy" size={14} color={colors.primaryContainer} />
          <Text variant="caption" color={colors.primaryContainer} style={{ fontWeight: "700" }}>
            VIEW ALGIERS LEADERBOARD →
          </Text>
        </TouchableOpacity>
      </Card>

      {/* Segmented Navigation Tabs */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setActiveTab("roster")}
          style={[styles.tabItem, activeTab === "roster" && styles.tabItemActive]}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === "roster" }}
        >
          <Icon
            name="users"
            size={16}
            color={activeTab === "roster" ? colors.brand : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabItemText,
              activeTab === "roster" ? styles.tabItemTextActive : styles.tabItemTextInactive,
            ]}
          >
            Roster ({team.members.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setActiveTab("history")}
          style={[styles.tabItem, activeTab === "history" && styles.tabItemActive]}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === "history" }}
        >
          <Icon
            name="trophy"
            size={16}
            color={activeTab === "history" ? colors.brand : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabItemText,
              activeTab === "history" ? styles.tabItemTextActive : styles.tabItemTextInactive,
            ]}
          >
            History
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setActiveTab("tactics")}
          style={[styles.tabItem, activeTab === "tactics" && styles.tabItemActive]}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === "tactics" }}
        >
          <Icon
            name="shield"
            size={16}
            color={activeTab === "tactics" ? colors.brand : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabItemText,
              activeTab === "tactics" ? styles.tabItemTextActive : styles.tabItemTextInactive,
            ]}
          >
            Lineup
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setActiveTab("settings")}
          style={[styles.tabItem, activeTab === "settings" && styles.tabItemActive]}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === "settings" }}
        >
          <Icon
            name="settings"
            size={16}
            color={activeTab === "settings" ? colors.brand : colors.textSecondary}
          />
          <Text
            style={[
              styles.tabItemText,
              activeTab === "settings" ? styles.tabItemTextActive : styles.tabItemTextInactive,
            ]}
          >
            Settings
          </Text>
        </TouchableOpacity>
      </View>

      {/* TAB 1: Team Roster */}
      {activeTab === "roster" && (
        <View style={styles.sectionContainer}>
          {/* Roster: Captain first, then members */}
          <Text variant="overline" color={colors.textSecondary}>
            Players ({summary.members.length})
          </Text>
          <Card padded={false} style={styles.rosterCard}>
            {summary.members.map((m) => {
              const isSelf = m.userId === user?.id;
              const isMemberCaptain = isCaptainMember(m);

              return (
                <View key={m.userId} style={styles.memberRow}>
                  <Avatar name={m.displayName} uri={m.avatarUrl} size={40} ring={isMemberCaptain} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.memberInfoTitleRow}>
                      <Text variant="titleS" numberOfLines={1}>
                        {m.displayName} {isSelf ? "(You)" : ""}
                      </Text>
                      {isMemberCaptain ? (
                        <Badge label="Captain" tone="brand" />
                      ) : (
                        <Text variant="caption">Member</Text>
                      )}
                    </View>
                    <Text variant="caption" color={colors.textSecondary}>
                      Position: {m.primaryPosition ?? "FLEX"} · {m.verifiedAppearances} apps
                    </Text>
                  </View>

                  {/* Captain actions for other members */}
                  {isCaptain && !isSelf && (
                    <View style={styles.captainMemberActions}>
                      <TouchableOpacity
                        onPress={() => handleConfirmTransfer(m)}
                        style={styles.actionIconButton}
                        accessibilityRole="button"
                        accessibilityLabel={`Transfer captaincy to ${m.displayName}`}
                      >
                        <Icon name="shield-check" color={colors.brand} size={18} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleConfirmRemove(m.userId, m.displayName)}
                        style={styles.actionIconButton}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${m.displayName} from team`}
                      >
                        <Icon name="user-minus" color={colors.loss} size={18} />
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}
          </Card>

          {/* Invite Section (Captain only) */}
          {isCaptain ? (
            <Card style={{ gap: spacing.sm, marginTop: spacing.xs }}>
              <Text variant="overline">Captain actions</Text>
              <Text variant="caption" color={colors.textSecondary}>
                Invite a player by email. Use the shield and remove buttons on a player to transfer captaincy or remove them.
              </Text>
              <Input
                placeholder="player@example.com"
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
              {inviteMsg ? (
                <Text
                  variant="caption"
                  color={inviteMsg.type === "success" ? colors.success : colors.danger}
                >
                  {inviteMsg.text}
                </Text>
              ) : null}
              <Button
                label="Send Invite"
                loading={invite.isPending}
                onPress={() => invite.mutate()}
                disabled={!email.trim() || invite.isPending}
              />
            </Card>
          ) : (
            <Card style={{ gap: spacing.xs, marginTop: spacing.xs }}>
              <Text variant="caption" color={colors.textSecondary}>
                Only the Captain can invite or remove players and change the lineup.
              </Text>
              <Button
                label="Leave Team"
                variant="danger"
                loading={leave.isPending}
                onPress={handleConfirmLeave}
              />
            </Card>
          )}
        </View>
      )}

      {/* TAB 2: Rating History & Record */}
      {activeTab === "history" && (
        <View style={styles.sectionContainer}>
          {/* Record Breakdown Card */}
          <Card padded style={styles.recordSummaryCard}>
            <View style={styles.recordCardHeader}>
              <View>
                <Text variant="overline" color={colors.textSecondary}>
                  COMPETITIVE SUMMARY
                </Text>
                <Text variant="headlineLgMobile" color={colors.primary}>
                  {summary.rating.isRated ? `${summary.rating.label} ELO` : "Unranked"}
                </Text>
              </View>
              <Badge label={relInfo.badgeText} tone={relInfo.tone} />
            </View>

            <View style={styles.recordGrid}>
              <View style={styles.recordGridItem}>
                <Text variant="caption" color={colors.textSecondary}>
                  MATCHES
                </Text>
                <Text style={styles.recordGridValue}>{competitive.matchesPlayed}</Text>
              </View>
              <View style={styles.recordGridItem}>
                <Text variant="caption" color={colors.textSecondary}>
                  RECORD
                </Text>
                <Text style={styles.recordGridValue}>
                  {competitive.wins}W - {competitive.draws}D - {competitive.losses}L
                </Text>
              </View>
              <View style={styles.recordGridItem}>
                <Text variant="caption" color={colors.textSecondary}>
                  WIN RATE
                </Text>
                <Text style={styles.recordGridValue}>
                  {competitive.matchesPlayed > 0
                    ? `${Math.round((competitive.wins / competitive.matchesPlayed) * 100)}%`
                    : "0%"}
                </Text>
              </View>
            </View>

            <View style={styles.reliabilityDetailBox}>
              <Text variant="caption" color={colors.textSecondary}>
                <Text style={{ fontWeight: "700", color: colors.onSurface }}>Reliability: </Text>
                {relInfo.description}
              </Text>
            </View>
          </Card>

          {/* Rating Movement History List */}
          <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
            <Text variant="overline">RATING MOVEMENT HISTORY</Text>

            {isLoadingHistory ? (
              <Card padded style={{ alignItems: "center", paddingVertical: spacing.lg }}>
                <ActivityIndicator color={colors.primaryContainer} size="small" />
                <Text variant="caption" color={colors.textMuted} style={{ marginTop: 8 }}>
                  Loading rating history.
                </Text>
              </Card>
            ) : historyError ? (
              <Card padded style={{ alignItems: "center", paddingVertical: spacing.md }}>
                <Icon name="alert-triangle" size={24} color={colors.danger} />
                <Text variant="caption" color={colors.danger} style={{ marginTop: 6 }}>
                  Could not load rating history.
                </Text>
                <Button
                  label="RETRY"
                  size="sm"
                  onPress={() => void refetchHistory()}
                  style={{ marginTop: 8 }}
                />
              </Card>
            ) : !ratingHistoryData?.items || ratingHistoryData.items.length === 0 ? (
              <Card padded style={{ alignItems: "center", paddingVertical: spacing.lg }}>
                <Icon name="trophy" size={28} color={colors.textMuted} />
                <Text variant="titleS" color={colors.onSurface} style={{ marginTop: 8 }}>
                  NO RATING HISTORY YET
                </Text>
                <Text
                  variant="caption"
                  color={colors.textSecondary}
                  style={{ textAlign: "center", marginTop: 4, maxWidth: 260 }}
                >
                  Rating movement appears here after completing verified competitive matches with other teams.
                </Text>
              </Card>
            ) : (
              ratingHistoryData.items.map((entry) => {
                const movement = formatRatingMovement(
                  entry.ratingBefore,
                  entry.ratingChange,
                  entry.ratingAfter,
                );
                const verificationLabel = formatVerificationMethod(
                  entry.match?.verificationMethod,
                );
                const opponentName = entry.opponent?.name ?? "Opponent Team";

                return (
                  <Card key={entry.id} padded style={styles.historyEntryCard}>
                    <View style={styles.historyEntryTop}>
                      <View style={{ flex: 1, marginRight: spacing.xs }}>
                        <Text variant="titleS" color={colors.primary} numberOfLines={1}>
                          vs {opponentName}
                        </Text>
                        <Text variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }}>
                          {entry.match?.homeScore != null && entry.match?.awayScore != null
                            ? `Score: ${entry.match.homeScore} - ${entry.match.awayScore}`
                            : "Match Result"}
                          {" · "}
                          {new Date(entry.createdAt).toLocaleDateString()}
                        </Text>
                      </View>

                      <Badge
                        label={movement.formattedDelta}
                        tone={movement.tone}
                      />
                    </View>

                    {/* Rating Movement Display: 1292 → +24 → 1316 */}
                    <View style={styles.movementRow}>
                      <Text style={styles.movementText}>
                        {movement.before}
                        <Text style={{ color: colors.textMuted }}> → </Text>
                        <Text
                          style={{
                            color:
                              movement.tone === "win"
                                ? colors.secondaryContainer
                                : movement.tone === "loss"
                                  ? colors.danger
                                  : colors.draw,
                            fontWeight: "700",
                          }}
                        >
                          {movement.formattedDelta}
                        </Text>
                        <Text style={{ color: colors.textMuted }}> → </Text>
                        {movement.after}
                      </Text>
                    </View>

                    {/* Result Verification Method */}
                    <View style={styles.verificationRow}>
                      <Icon name="check" size={13} color={colors.secondaryContainer} />
                      <Text variant="caption" color={colors.textSecondary} style={{ fontSize: 11 }}>
                        {verificationLabel}
                      </Text>
                    </View>
                  </Card>
                );
              })
            )}
          </View>
        </View>
      )}

      {/* TAB 3: Tactics & Lineups */}
      {activeTab === "tactics" && (
        <View style={styles.sectionContainer}>
          {!isCaptain ? (
            <Text variant="caption" color={colors.textSecondary}>
              Only the Captain can change the lineup. You can view it here.
            </Text>
          ) : null}
          <LineupEditor
            teamId={teamId}
            members={team.members}
            isCaptain={summary.canEditLineup}
          />
        </View>
      )}

      {/* TAB 3: Settings & Lifecycle */}
      {activeTab === "settings" && (
        <View style={styles.sectionContainer}>
          <Card style={{ gap: spacing.md }}>
            <Text variant="titleS">Team Metadata</Text>
            <View style={styles.metaRow}>
              <Text variant="caption" color={colors.textSecondary}>
                Status
              </Text>
              <Badge
                label={team.status}
                tone={team.status === "ACTIVE" ? "brand" : "draw"}
              />
            </View>
            <View style={styles.metaRow}>
              <Text variant="caption" color={colors.textSecondary}>
                Matches Played
              </Text>
              <Text variant="bodySmall">{competitive.matchesPlayed}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text variant="caption" color={colors.textSecondary}>
                Created On
              </Text>
              <Text variant="bodySmall">
                {new Date(team.createdAt).toLocaleDateString("en-US", {
                  dateStyle: "medium",
                })}
              </Text>
            </View>
          </Card>

          {isCaptain ? (
            <Card style={{ gap: spacing.sm }}>
              <Text variant="titleS">Team Lifecycle Controls</Text>
              <Text variant="caption" color={colors.textSecondary}>
                {isArchived
                  ? "Reactivate this team to resume matchmaking and pitch bookings."
                  : "Archiving your team makes it inactive for new challenges and matchmaking while keeping match history intact."}
              </Text>

              {isArchived ? (
                <Button
                  label="Reactivate Team"
                  variant="primary"
                  loading={reactivateTeam.isPending}
                  onPress={() => reactivateTeam.mutate()}
                />
              ) : (
                <Button
                  label="Archive Team"
                  variant="secondary"
                  loading={archiveTeam.isPending}
                  onPress={handleConfirmArchive}
                />
              )}
            </Card>
          ) : (
            <Text variant="caption" color={colors.textSecondary}>
              Archiving or reactivating the team is available to the Captain only.
            </Text>
          )}

          {/* Member Leave button in Settings as well */}
          <Button
            label="Leave Team"
            variant="danger"
            loading={leave.isPending}
            onPress={handleConfirmLeave}
          />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bgBase,
  },
  center: {
    justifyContent: "center",
    alignItems: "center",
  },
  content: {
    padding: spacing.gutter,
    gap: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  archivedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.drawBg,
    padding: spacing.sm + 2,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: "rgba(255, 178, 0, 0.4)",
  },
  headerCard: {
    gap: spacing.sm,
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  statsBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  eloBadge: {
    backgroundColor: colors.surface2,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderGreen,
  },
  eloLabel: {
    fontFamily: "ArchivoNarrow_700Bold",
    fontSize: 11,
    letterSpacing: 0.8,
    color: colors.brand,
  },
  eloNumber: {
    fontFamily: "ArchivoNarrow_700Bold",
    fontSize: 18,
    lineHeight: 20,
    color: colors.textPrimary,
    fontVariant: ["tabular-nums"],
  },
  standingText: { flex: 1, gap: 2, minWidth: 140 },
  tabBar: {
    flexDirection: "row",
    backgroundColor: colors.surface1,
    borderRadius: radii.lg,
    padding: 4,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    marginVertical: spacing.xs,
  },
  tabItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    minHeight: 44,
  },
  tabItemActive: {
    backgroundColor: colors.surface3,
    borderWidth: 1,
    borderColor: colors.borderGreen,
  },
  tabItemText: {
    fontFamily: "Archivo_600SemiBold",
    fontSize: 13,
  },
  tabItemTextActive: {
    color: colors.brand,
  },
  tabItemTextInactive: {
    color: colors.textSecondary,
  },
  sectionContainer: {
    gap: spacing.sm,
  },
  rosterCard: {
    paddingHorizontal: spacing.md,
  },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
    minHeight: 56,
  },
  memberInfoTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  captainMemberActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  actionIconButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.sm,
    backgroundColor: colors.surface2,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  leaderboardLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingTop: 4,
  },
  recordSummaryCard: {
    gap: spacing.sm,
  },
  recordCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  recordGrid: {
    flexDirection: "row",
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: radii.md,
    padding: spacing.sm,
    justifyContent: "space-around",
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  recordGridItem: {
    alignItems: "center",
    gap: 2,
  },
  recordGridValue: {
    fontFamily: fontFamily.stats,
    fontSize: 14,
    color: colors.primary,
    fontWeight: "700",
  },
  reliabilityDetailBox: {
    paddingTop: 4,
  },
  historyEntryCard: {
    gap: spacing.xs,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  historyEntryTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  movementRow: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignSelf: "flex-start",
  },
  movementText: {
    fontFamily: fontFamily.stats,
    fontSize: 14,
    color: colors.textPrimary,
  },
  verificationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 2,
  },
});
