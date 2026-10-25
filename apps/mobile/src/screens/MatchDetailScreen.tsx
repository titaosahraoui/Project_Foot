import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type {
  FormatCode,
  MatchDetail,
  MatchLineupSnapshot,
  MatchLineupsResponse,
  PlayerCard as SharedPlayerCard,
  TeamDetail,
} from "@footconnect/shared";
import { colors, radii, shadows, spacing } from "@footconnect/ui";
import { Avatar, Badge, Button, Card, Icon, PlayerCard, Text } from "../components/ui";
import { MatchResultSection } from "../components/match/MatchResultSection";
import {
  FORMATION_CONFIGS,
  FormationBoard,
  type FormationSlotAssignment,
} from "../components/team/FormationBoard";
import { useAuth } from "../lib/auth-context";
import { api } from "../lib/api";
import {
  formatMatchShareText,
  getMatchStatusMeta,
  getPitchFullAddress,
} from "../lib/match-helpers";
import type { PlayStackParamList } from "../navigation";
import { fontFamily } from "../theme/fonts";

type Props = NativeStackScreenProps<PlayStackParamList, "MatchDetail">;

export function MatchDetailScreen({ route, navigation }: Props) {
  const { matchId } = route.params;
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [activeLineupTeam, setActiveLineupTeam] = useState<"HOME" | "AWAY">("HOME");
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);

  // Lineup editor state
  const [isLineupModalOpen, setIsLineupModalOpen] = useState(false);
  const [selectedPosition, setSelectedPosition] = useState<string | null>(null);
  const [draftSlots, setDraftSlots] = useState<Map<string, string>>(new Map());
  const [lineupError, setLineupError] = useState<string | null>(null);
  const [isCancellingBooking, setIsCancellingBooking] = useState(false);

  // 1. Query match details by matchId
  const {
    data: match,
    isLoading: isMatchLoading,
    isRefetching: isMatchRefetching,
    error: matchError,
    refetch: refetchMatch,
  } = useQuery<MatchDetail>({
    queryKey: ["match", matchId],
    queryFn: () => api.getMatch(matchId),
    enabled: !!matchId,
  });

  // 2. Query match lineups by matchId
  const {
    data: lineups,
    isLoading: isLineupsLoading,
    error: lineupsError,
    refetch: refetchLineups,
  } = useQuery<MatchLineupsResponse>({
    queryKey: ["match-lineups", matchId],
    queryFn: () => api.getMatchLineups(matchId),
    enabled: !!matchId,
  });

  // Determine captain status and captain's team ID
  const isHomeCaptain = match?.homeCaptainId === user?.id;
  const isAwayCaptain = match?.awayCaptainId === user?.id;
  const isCaptain = isHomeCaptain || isAwayCaptain;
  const captainTeamId = isHomeCaptain ? match?.homeTeamId : isAwayCaptain ? match?.awayTeamId : null;
  const captainTeamName = isHomeCaptain ? match?.homeTeam.name : isAwayCaptain ? match?.awayTeam.name : null;

  // Query captain's team details (to get active members for lineup assignment)
  const { data: captainTeam } = useQuery<TeamDetail>({
    queryKey: ["team", captainTeamId],
    queryFn: () => api.getTeam(captainTeamId!),
    enabled: !!captainTeamId && isLineupModalOpen,
  });

  const currentHomeSnapshot: MatchLineupSnapshot | null =
    lineups?.homeTeam?.current ?? null;
  const currentAwaySnapshot: MatchLineupSnapshot | null =
    lineups?.awayTeam?.current ?? null;

  const activeSnapshot =
    activeLineupTeam === "HOME" ? currentHomeSnapshot : currentAwaySnapshot;

  const currentCaptainSnapshot = isHomeCaptain
    ? currentHomeSnapshot
    : isAwayCaptain
      ? currentAwaySnapshot
      : null;

  const formatCode = (match?.format as FormatCode) || "FIVE_A_SIDE";
  const formationConfig = FORMATION_CONFIGS[formatCode] ?? FORMATION_CONFIGS.FIVE_A_SIDE;

  // Submit Lineup Mutation
  const submitLineupMutation = useMutation({
    mutationFn: async () => {
      if (!captainTeamId || !match) {
        throw new Error("Missing captain team or match");
      }

      const slotsPayload = formationConfig.positions
        .map((pos, idx) => {
          const uId = draftSlots.get(pos.code);
          if (!uId) return null;
          return {
            userId: uId,
            positionCode: pos.code,
            sortOrder: idx,
          };
        })
        .filter((s): s is { userId: string; positionCode: string; sortOrder: number } => s !== null);

      const hasExisting = !!currentCaptainSnapshot;

      return api.submitMatchLineup(matchId, captainTeamId, {
        formationCode: formationConfig.formationCode,
        slots: slotsPayload,
        replace: hasExisting ? true : undefined,
        reason: hasExisting ? "Lineup modified by captain" : undefined,
      });
    },
    onSuccess: async () => {
      // Invalidate queries by matchId
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["match", matchId] }),
        queryClient.invalidateQueries({ queryKey: ["match-lineups", matchId] }),
        queryClient.invalidateQueries({ queryKey: ["my-matches"] }),
      ]);
      setIsLineupModalOpen(false);
      setLineupError(null);
      Alert.alert(
        "Lineup Saved!",
        "Your squad formation and starting lineup have been registered for this fixture.",
      );
    },
    onError: async (err: any) => {
      // Refresh match and lineup state on error to sync with server truth (stale state prevention)
      await Promise.all([refetchMatch(), refetchLineups()]);
      setLineupError(
        err?.message || "Failed to submit lineup. Please check all position assignments.",
      );
    },
  });

  const handleCancelBooking = async () => {
    if (!match?.bookingId) return;

    const executeCancel = async () => {
      setIsCancellingBooking(true);
      try {
        await api.cancelBooking(match.bookingId);
        await Promise.all([
          refetchMatch(),
          queryClient.invalidateQueries({ queryKey: ["my-matches"] }),
        ]);
        Alert.alert("Booking Cancelled", "This match fixture reservation has been cancelled.");
      } catch (err: unknown) {
        // Refresh match state on error to reflect server truth (stale state prevention)
        await refetchMatch();
        Alert.alert(
          "Cancellation Failed",
          err instanceof Error ? err.message : "Could not cancel match. Details refreshed.",
        );
      } finally {
        setIsCancellingBooking(false);
      }
    };

    if (Platform.OS === "web") {
      if (window.confirm("Are you sure you want to cancel this match booking?")) {
        void executeCancel();
      }
    } else {
      Alert.alert(
        "Cancel Match Booking",
        "Are you sure you want to cancel this scheduled fixture? This action cannot be undone.",
        [
          { text: "Keep Fixture", style: "cancel" },
          {
            text: "Cancel Booking",
            style: "destructive",
            onPress: () => {
              void executeCancel();
            },
          },
        ],
      );
    }
  };

  // Open lineup modal and initialize draft
  const handleOpenLineupEditor = () => {
    const existing = currentCaptainSnapshot;
    const initialMap = new Map<string, string>();
    if (existing?.players) {
      for (const p of existing.players) {
        initialMap.set(p.positionCode, p.userId);
      }
    }
    setDraftSlots(initialMap);
    setSelectedPosition(null);
    setLineupError(null);
    setIsLineupModalOpen(true);
  };

  const handleAssignPlayer = (userId: string) => {
    if (!selectedPosition) return;
    setDraftSlots((prev) => {
      const next = new Map(prev);
      for (const [pos, id] of next.entries()) {
        if (id === userId) next.delete(pos);
      }
      next.set(selectedPosition, userId);
      return next;
    });
    setSelectedPosition(null);
  };

  const handleClearSlot = (posCode: string) => {
    setDraftSlots((prev) => {
      const next = new Map(prev);
      next.delete(posCode);
      return next;
    });
  };

  // Share actions
  const handleShareMatch = async () => {
    if (!match) return;
    const shareText = formatMatchShareText(match);
    try {
      await Share.share({
        title: `${match.homeTeam.name} vs ${match.awayTeam.name}`,
        message: shareText,
      });
    } catch {
      // Ignored
    }
  };

  const handleCopyAddress = () => {
    if (!match) return;
    const fullAddress = getPitchFullAddress(match.pitch);
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(fullAddress);
    }
    setCopiedNotice("Address copied to clipboard!");
    setTimeout(() => setCopiedNotice(null), 3000);
  };

  const handleOpenMap = () => {
    if (!match) return;
    const query = encodeURIComponent(getPitchFullAddress(match.pitch));
    const url = Platform.select({
      ios: `maps:0,0?q=${query}`,
      default: `https://www.google.com/maps/search/?api=1&query=${query}`,
    });
    void Linking.openURL(url);
  };

  const handleRefresh = async () => {
    await Promise.all([refetchMatch(), refetchLineups()]);
  };

  // 1. Forbidden State (403)
  const isForbidden =
    (matchError as any)?.status === 403 ||
    matchError?.message?.toLowerCase().includes("forbidden") ||
    matchError?.message?.toLowerCase().includes("permission");

  if (isForbidden) {
    return (
      <View style={styles.errorScreen}>
        <Card elite style={styles.errorBox}>
          <Icon name="shield" size={44} color={colors.danger} />
          <Text variant="headlineMd" color={colors.danger} style={{ marginTop: 12, textAlign: "center" }}>
            ACCESS FORBIDDEN
          </Text>
          <Text
            variant="bodySm"
            color={colors.onSurfaceVariant}
            style={{ textAlign: "center", marginTop: 8, lineHeight: 20 }}
          >
            You are not an active member or designated captain of either participating squad, the
            pitch facility owner, or an administrator.
          </Text>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 20 }}>
            <Button
              label="Retry"
              variant="secondary"
              size="sm"
              onPress={() => refetchMatch()}
            />
            <Button
              label="Go Back"
              size="sm"
              onPress={() => navigation.goBack()}
            />
          </View>
        </Card>
      </View>
    );
  }

  // 2. Generic Error State with Retry
  if (matchError || (!isMatchLoading && !match)) {
    return (
      <View style={styles.errorScreen}>
        <Card elite style={styles.errorBox}>
          <Icon name="alert-triangle" size={44} color={colors.danger} />
          <Text variant="headlineMd" color={colors.danger} style={{ marginTop: 12, textAlign: "center" }}>
            FIXTURE UNAVAILABLE
          </Text>
          <Text
            variant="bodySm"
            color={colors.onSurfaceVariant}
            style={{ textAlign: "center", marginTop: 8 }}
          >
            {matchError instanceof Error
              ? matchError.message
              : "Could not find or retrieve match fixture details."}
          </Text>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 20 }}>
            <Button
              label="Retry"
              size="sm"
              variant="secondary"
              onPress={() => refetchMatch()}
            />
            <Button
              label="Go Back"
              size="sm"
              onPress={() => navigation.goBack()}
            />
          </View>
        </Card>
      </View>
    );
  }

  // 3. Loading State
  if (isMatchLoading || !match) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={colors.primaryContainer} />
        <Text variant="bodySm" color={colors.onSurfaceVariant} style={{ marginTop: 14 }}>
          Loading match fixture & lineups...
        </Text>
      </View>
    );
  }

  const statusMeta = getMatchStatusMeta(match.status);

  // Formation board assignments for active snapshot
  const activeFormationSlots: FormationSlotAssignment[] = (activeSnapshot?.players ?? []).map((p) => ({
    positionCode: p.positionCode,
    userId: p.userId,
    sortOrder: p.sortOrder,
  }));

  const activeRosterMembers: SharedPlayerCard[] = (activeSnapshot?.players ?? []).map((p) => ({
    userId: p.userId,
    displayName: p.displayName,
    avatarUrl: p.avatarUrl,
    teamRole: "MEMBER" as const,
    joinedAt: "",
    verifiedAppearances: 0,
    cardTheme: "FOOTCONNECT_BASE" as const,
    primaryPosition: (p.primaryPosition as any) ?? null,
  }));

  // Lineup submission validation
  const filledCount = draftSlots.size;
  const isLineupReady =
    filledCount === formationConfig.playerCount && draftSlots.has("GK");

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isMatchRefetching}
            onRefresh={handleRefresh}
            tintColor={colors.primaryContainer}
            colors={[colors.primaryContainer]}
          />
        }
      >
        {/* Cancelled / No-Show Alert Banners */}
        {statusMeta.isCancelled && (
          <View style={styles.cancelledBanner}>
            <Icon name="alert-triangle" size={20} color={colors.danger} />
            <View style={{ flex: 1 }}>
              <Text variant="labelSm" color={colors.danger} style={{ fontWeight: "700" }}>
                MATCH CANCELLED
              </Text>
              <Text variant="caption" color={colors.onSurfaceVariant}>
                This scheduled fixture was cancelled. The pitch slot has been released.
              </Text>
            </View>
          </View>
        )}

        {statusMeta.isNoShow && (
          <View style={styles.noShowBanner}>
            <Icon name="alert-triangle" size={20} color={colors.warning} />
            <View style={{ flex: 1 }}>
              <Text variant="labelSm" color={colors.warning} style={{ fontWeight: "700" }}>
                NO-SHOW RECORDED
              </Text>
              <Text variant="caption" color={colors.onSurfaceVariant}>
                One or more squads failed to arrive at the venue.
              </Text>
            </View>
          </View>
        )}

        {/* Copy Notification Toast */}
        {copiedNotice && (
          <View style={styles.toast}>
            <Icon name="check" size={16} color="#00fd93" />
            <Text variant="caption" color="#00fd93" style={{ fontWeight: "600" }}>
              {copiedNotice}
            </Text>
          </View>
        )}

        {/* Teams Matchup Card */}
        <Card elite glow padded style={styles.matchupCard}>
          <View style={styles.matchupTop}>
            <View style={styles.matchupBadgeRow}>
              <Icon name="trophy" size={15} color={colors.primaryContainer} />
              <Text variant="labelSm" color={colors.primary} style={{ fontWeight: "700" }}>
                FOOTCONNECT FIXTURE
              </Text>
            </View>
            <Badge
              label={statusMeta.label}
              tone={statusMeta.tone}
            />
          </View>

          <View style={styles.matchupTeams}>
            {/* Home Team */}
            <View style={styles.teamBox}>
              <View style={styles.teamEmblemLarge}>
                <Text style={styles.teamEmblemLargeText}>
                  {match.homeTeam.name.slice(0, 2).toUpperCase()}
                </Text>
              </View>
              <Text variant="headlineMd" color={colors.primary} style={styles.teamNameTitle}>
                {match.homeTeam.name.toUpperCase()}
              </Text>
              <Text variant="labelSm" color={colors.primaryContainer}>
                ELO: {match.homeTeam.elo}
              </Text>
              <View style={styles.captainRow}>
                <View style={styles.captainMiniBadge}>
                  <Text style={styles.captainMiniText}>C</Text>
                </View>
                <Text variant="caption" color={colors.onSurfaceVariant} numberOfLines={1}>
                  {match.homeCaptain.displayName}
                </Text>
              </View>
            </View>

            {/* VS Pill */}
            <View style={styles.matchupCenter}>
              <View style={styles.vsPillLarge}>
                <Text style={styles.vsPillLargeText}>VS</Text>
              </View>
              <Text style={styles.algiersKickoffBadge}>{match.algiersKickoffLabel}</Text>
            </View>

            {/* Away Team */}
            <View style={styles.teamBox}>
              <View style={[styles.teamEmblemLarge, { borderColor: colors.secondaryContainer }]}>
                <Text style={[styles.teamEmblemLargeText, { color: colors.secondaryContainer }]}>
                  {match.awayTeam.name.slice(0, 2).toUpperCase()}
                </Text>
              </View>
              <Text variant="headlineMd" color={colors.primary} style={styles.teamNameTitle}>
                {match.awayTeam.name.toUpperCase()}
              </Text>
              <Text variant="labelSm" color={colors.secondaryContainer}>
                ELO: {match.awayTeam.elo}
              </Text>
              <View style={styles.captainRow}>
                <View style={[styles.captainMiniBadge, { borderColor: colors.secondaryContainer }]}>
                  <Text style={[styles.captainMiniText, { color: colors.secondaryContainer }]}>C</Text>
                </View>
                <Text variant="caption" color={colors.onSurfaceVariant} numberOfLines={1}>
                  {match.awayCaptain.displayName}
                </Text>
              </View>
            </View>
          </View>
        </Card>

        {/* Schedule & Algiers Local Time Card */}
        <Card padded style={styles.infoCard}>
          <View style={styles.cardSectionHeader}>
            <Icon name="calendar" size={16} color={colors.primaryContainer} />
            <Text variant="labelSm" color={colors.primary} style={{ fontWeight: "700" }}>
              MATCH SCHEDULE (AFRICA/ALGIERS)
            </Text>
          </View>

          <View style={styles.scheduleGrid}>
            <View style={styles.scheduleCol}>
              <Text variant="caption" color={colors.onSurfaceVariant}>
                DATE
              </Text>
              <Text variant="bodyMd" color={colors.onSurface} style={{ fontWeight: "700", marginTop: 2 }}>
                {match.algiersDateLabel}
              </Text>
            </View>

            <View style={styles.scheduleCol}>
              <Text variant="caption" color={colors.onSurfaceVariant}>
                TIME WINDOW
              </Text>
              <Text variant="bodyMd" color={colors.primaryContainer} style={{ fontWeight: "700", marginTop: 2 }}>
                {match.algiersTimeRangeLabel}
              </Text>
            </View>
          </View>
        </Card>

        {/* Venue, Pitch & Map Copy Card */}
        <Card padded style={styles.infoCard}>
          <View style={styles.cardSectionHeader}>
            <Icon name="map-pin" size={16} color={colors.primaryContainer} />
            <Text variant="labelSm" color={colors.primary} style={{ fontWeight: "700" }}>
              PITCH & VENUE LOCATION
            </Text>
          </View>

          <View style={{ marginTop: 8 }}>
            <Text variant="headlineMd" color={colors.onSurface}>
              {match.pitch.name}
            </Text>
            <Text variant="bodySm" color={colors.onSurfaceVariant} style={{ marginTop: 2 }}>
              {match.pitch.address ? `${match.pitch.address}, ` : ""}
              {match.pitch.city}
            </Text>
            <View style={styles.pitchPillsRow}>
              <View style={styles.subtlePill}>
                <Text style={styles.subtlePillText}>Surface: {match.pitch.surface}</Text>
              </View>
              <View style={styles.subtlePill}>
                <Text style={styles.subtlePillText}>
                  Format: {match.format.replace(/_/g, " ")}
                </Text>
              </View>
            </View>
          </View>

          {/* Map & Address Copy Actions */}
          <View style={styles.mapActionsRow}>
            <Button
              label="Copy Address"
              size="sm"
              variant="secondary"
              icon={<Icon name="edit" size={14} color={colors.onSurface} />}
              onPress={handleCopyAddress}
              style={{ flex: 1 }}
            />
            <Button
              label="Open in Maps"
              size="sm"
              variant="secondary"
              icon={<Icon name="arrow-right" size={14} color={colors.onSurface} />}
              onPress={handleOpenMap}
              style={{ flex: 1 }}
            />
          </View>
        </Card>

        {/* Booking State & Fee Card */}
        <Card padded style={styles.infoCard}>
          <View style={styles.cardSectionHeader}>
            <Icon name="shield" size={16} color={colors.primaryContainer} />
            <Text variant="labelSm" color={colors.primary} style={{ fontWeight: "700" }}>
              BOOKING & COMMERCIAL STATE
            </Text>
          </View>

          <View style={styles.bookingDetailsRow}>
            <View style={{ flex: 1 }}>
              <Text variant="caption" color={colors.onSurfaceVariant}>
                TOTAL PITCH FEE
              </Text>
              <Text variant="titleM" color="#00fd93" style={{ marginTop: 2 }}>
                {(match.priceAmountMinor / 100).toLocaleString()} {match.currency}
              </Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text variant="caption" color={colors.onSurfaceVariant}>
                PAYMENT STATUS
              </Text>
              <Badge
                label={match.paymentStatus.replace(/_/g, " ")}
                tone={match.paymentStatus.includes("PAID") ? "win" : "draw"}
              />
            </View>
          </View>

          <View style={{ marginTop: spacing.sm, paddingTop: spacing.xs, borderTopWidth: 1, borderTopColor: colors.borderSubtle }}>
            <Text variant="caption" color={colors.onSurfaceVariant}>
              Facility Owner: <Text color={colors.onSurface}>{match.pitchOwner.displayName}</Text>
            </Text>
          </View>
        </Card>

        {/* Calendar & Share Action Bar (No Chat) */}
        <Card padded style={styles.shareCard}>
          <View style={styles.cardSectionHeader}>
            <Icon name="zap" size={16} color={colors.primaryContainer} />
            <Text variant="labelSm" color={colors.primary} style={{ fontWeight: "700" }}>
              CALENDAR & SHARE FIXTURE
            </Text>
          </View>
          <Text variant="caption" color={colors.onSurfaceVariant} style={{ marginTop: 4 }}>
            Export clean fixture logistics directly to your calendar or share via message.
          </Text>

          <Button
            label="Share Fixture Details"
            size="md"
            glow
            icon={<Icon name="zap" size={16} color={colors.onPrimary} />}
            onPress={handleShareMatch}
            style={{ marginTop: spacing.sm }}
          />
        </Card>

        {/* Captain Lineup Action Banner */}
        {match.viewerActions.canSubmitLineup && (
          <Card elite glow padded style={styles.captainCtaCard}>
            <View style={styles.captainCtaHeader}>
              <View style={styles.captainIconCircle}>
                <Icon name="award" size={20} color={colors.primaryContainer} />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="labelSm" color={colors.primaryContainer} style={{ fontWeight: "700" }}>
                  SQUAD CAPTAIN ACTION
                </Text>
                <Text variant="caption" color={colors.onSurfaceVariant}>
                  {currentCaptainSnapshot
                    ? `Lineup v${currentCaptainSnapshot.version} submitted. You may update assignments until match kickoff.`
                    : "No lineup submitted yet for your squad. Assign starting positions before kickoff!"}
                </Text>
              </View>
            </View>

            <Button
              label={currentCaptainSnapshot ? "EDIT SQUAD LINEUP" : "SET SQUAD LINEUP"}
              size="md"
              glow
              icon={<Icon name="users" size={16} color={colors.onPrimary} />}
              onPress={handleOpenLineupEditor}
              style={{ marginTop: spacing.sm }}
            />
          </Card>
        )}

        {/* Captain Cancellation Action Banner (M13-T07: viewerActions.canCancel) */}
        {match.viewerActions.canCancel && (
          <Card padded style={styles.cancelActionCard}>
            <View style={styles.cancelHeaderRow}>
              <Icon name="alert-triangle" size={18} color={colors.danger} />
              <View style={{ flex: 1 }}>
                <Text variant="labelSm" color={colors.danger} style={{ fontWeight: "700" }}>
                  CANCEL FIXTURE RESERVATION
                </Text>
                <Text variant="caption" color={colors.onSurfaceVariant} style={{ marginTop: 2 }}>
                  As an organizing captain, you may cancel this booking before the late cancellation window.
                </Text>
              </View>
            </View>
            <Button
              label={isCancellingBooking ? "Cancelling..." : "Cancel Match Booking"}
              size="sm"
              variant="secondary"
              onPress={handleCancelBooking}
              disabled={isCancellingBooking}
              style={{ marginTop: spacing.sm, borderColor: colors.danger }}
            />
          </Card>
        )}

        {/* Three-Party Result Consensus & Score Verification */}
        <MatchResultSection match={match} onUpdated={() => void refetchMatch()} />

        {/* FootConnect Cards & Formation (Lineups Section) */}
        <View style={styles.lineupSection}>
          <View style={styles.lineupHeader}>
            <Text variant="headlineMd" color={colors.primary}>
              TACTICAL FORMATION & SQUAD
            </Text>
            {activeSnapshot && (
              <Badge label={`v${activeSnapshot.version}`} tone="neutral" />
            )}
          </View>

          {/* Lineup Team Switcher */}
          <View style={styles.lineupTabs}>
            <TouchableOpacity
              style={[styles.lineupTabBtn, activeLineupTeam === "HOME" && styles.lineupTabBtnActive]}
              onPress={() => setActiveLineupTeam("HOME")}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.lineupTabText,
                  activeLineupTeam === "HOME" && styles.lineupTabTextActive,
                ]}
                numberOfLines={1}
              >
                {match.homeTeam.name.toUpperCase()}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.lineupTabBtn, activeLineupTeam === "AWAY" && styles.lineupTabBtnActive]}
              onPress={() => setActiveLineupTeam("AWAY")}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.lineupTabText,
                  activeLineupTeam === "AWAY" && styles.lineupTabTextActive,
                ]}
                numberOfLines={1}
              >
                {match.awayTeam.name.toUpperCase()}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Formation Board or Empty State */}
          {activeSnapshot ? (
            <View style={{ gap: spacing.md }}>
              {/* Formation Pitch Board */}
              <View style={styles.formationBoardWrapper}>
                <View style={styles.formationCodeHeader}>
                  <Text variant="labelSm" color={colors.onSurfaceVariant}>
                    FORMATION:{" "}
                    <Text color={colors.primaryContainer} style={{ fontWeight: "700" }}>
                      {activeSnapshot.formationCode}
                    </Text>
                  </Text>
                  <Text variant="caption" color={colors.onSurfaceVariant}>
                    {activeSnapshot.players.length} Starting Players
                  </Text>
                </View>

                <FormationBoard
                  format={formatCode}
                  slots={activeFormationSlots}
                  members={activeRosterMembers}
                  interactive={false}
                />
              </View>

              {/* FootConnect Player Cards */}
              <View style={{ gap: spacing.sm }}>
                <Text variant="labelSm" color={colors.onSurfaceVariant} style={{ letterSpacing: 0.5 }}>
                  STARTING ROSTER & FOOTCONNECT CARDS
                </Text>

                <View style={styles.cardsGrid}>
                  {activeSnapshot.players.map((player) => (
                    <View key={player.id} style={styles.cardContainer}>
                      <PlayerCard
                        displayName={player.displayName}
                        avatarUrl={player.avatarUrl}
                        primaryPosition={player.primaryPosition ?? player.positionCode}
                        position={player.positionCode}
                        width={150}
                        compact
                      />
                    </View>
                  ))}
                </View>
              </View>
            </View>
          ) : (
            <Card style={styles.emptyLineupCard}>
              <Icon name="users" size={36} color={colors.onSurfaceVariant} />
              <Text variant="titleS" color={colors.onSurface} style={{ marginTop: 8 }}>
                No Lineup Submitted Yet
              </Text>
              <Text variant="caption" color={colors.onSurfaceVariant} style={{ textAlign: "center", marginTop: 4 }}>
                The captain of {activeLineupTeam === "HOME" ? match.homeTeam.name : match.awayTeam.name} has not yet
                published their tactical lineup snapshot.
              </Text>
            </Card>
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Captain Lineup Editor Modal */}
      <Modal
        visible={isLineupModalOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setIsLineupModalOpen(false)}
      >
        <View style={styles.modalScreen}>
          {/* Modal Header */}
          <View style={styles.modalHeader}>
            <View>
              <Text variant="headlineMd" color={colors.primaryContainer}>
                MATCH LINEUP BUILDER
              </Text>
              <Text variant="caption" color={colors.onSurfaceVariant}>
                {captainTeamName} · {match.format.replace(/_/g, " ")} ({formationConfig.formationCode})
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setIsLineupModalOpen(false)}
              style={styles.modalCloseBtn}
            >
              <Icon name="x" size={20} color={colors.onSurface} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.modalScrollContent}>
            {lineupError && (
              <View style={styles.modalError}>
                <Icon name="alert-triangle" size={16} color={colors.danger} />
                <Text variant="caption" color={colors.danger} style={{ flex: 1 }}>
                  {lineupError}
                </Text>
              </View>
            )}

            {/* Instruction strip */}
            <View style={styles.instructionBanner}>
              <Icon name="info" size={16} color={colors.primaryContainer} />
              <Text variant="caption" color={colors.onSurfaceVariant} style={{ flex: 1 }}>
                Tap a position slot on the tactical pitch, then select an active roster player below.
                {` (${filledCount}/${formationConfig.playerCount} assigned)`}
              </Text>
            </View>

            {/* Interactive Pitch Board */}
            <View style={styles.modalPitchWrap}>
              <FormationBoard
                format={formatCode}
                slots={Array.from(draftSlots.entries()).map(([pos, uId], idx) => ({
                  positionCode: pos,
                  userId: uId,
                  sortOrder: idx,
                }))}
                members={captainTeam?.members ?? []}
                selectedPositionCode={selectedPosition}
                onSlotPress={(pos) => setSelectedPosition(pos)}
                interactive
              />
            </View>

            {/* Selected Position / Player Assignment Picker */}
            {selectedPosition && (
              <Card elite padded style={styles.pickerCard}>
                <View style={styles.pickerHeader}>
                  <Text variant="labelSm" color={colors.primaryContainer}>
                    ASSIGN TO POSITION: {selectedPosition}
                  </Text>
                  {draftSlots.has(selectedPosition) && (
                    <TouchableOpacity
                      onPress={() => handleClearSlot(selectedPosition)}
                      style={styles.clearSlotBtn}
                    >
                      <Text style={styles.clearSlotText}>Clear Slot</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={styles.playerPickerList}>
                  {captainTeam?.members?.map((member) => {
                    const isAlreadyAssigned = Array.from(draftSlots.values()).includes(member.userId);
                    const isAssignedHere = draftSlots.get(selectedPosition) === member.userId;

                    return (
                      <TouchableOpacity
                        key={member.userId}
                        style={[
                          styles.playerPickerItem,
                          isAssignedHere && styles.playerPickerItemActive,
                        ]}
                        onPress={() => handleAssignPlayer(member.userId)}
                        activeOpacity={0.7}
                      >
                        <Avatar name={member.displayName} size={32} />
                        <View style={{ flex: 1 }}>
                          <Text variant="labelSm" color={colors.onSurface}>
                            {member.displayName}
                          </Text>
                          <Text variant="caption" color={colors.onSurfaceVariant}>
                            {member.primaryPosition || "FLEX"}
                          </Text>
                        </View>
                        {isAssignedHere ? (
                          <Icon name="check" size={18} color={colors.primaryContainer} />
                        ) : isAlreadyAssigned ? (
                          <Text variant="caption" color={colors.onSurfaceVariant}>
                            Assigned
                          </Text>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </Card>
            )}

            {/* Submit CTA */}
            <Button
              label={
                submitLineupMutation.isPending
                  ? "Submitting Lineup..."
                  : isLineupReady
                    ? "CONFIRM & SUBMIT LINEUP"
                    : `ASSIGN ALL ${formationConfig.playerCount} POSITIONS`
              }
              size="lg"
              glow={isLineupReady}
              disabled={!isLineupReady || submitLineupMutation.isPending}
              onPress={() => submitLineupMutation.mutate()}
              style={{ marginTop: spacing.md }}
            />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgBase,
  },
  scrollContent: {
    padding: spacing.md,
    gap: spacing.md,
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: colors.bgBase,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  errorScreen: {
    flex: 1,
    backgroundColor: colors.bgBase,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  errorBox: {
    width: "100%",
    maxWidth: 380,
    alignItems: "center",
    padding: spacing.xl,
  },
  cancelledBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(255, 84, 73, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(255, 84, 73, 0.4)",
    borderRadius: radii.md,
    padding: spacing.md,
  },
  noShowBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(255, 178, 0, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(255, 178, 0, 0.4)",
    borderRadius: radii.md,
    padding: spacing.md,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(0, 253, 147, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(0, 253, 147, 0.35)",
    borderRadius: radii.md,
    padding: spacing.sm,
    justifyContent: "center",
  },
  matchupCard: {
    padding: spacing.md,
  },
  matchupTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingBottom: spacing.sm,
  },
  matchupBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  matchupTeams: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.md,
  },
  teamBox: {
    flex: 1,
    alignItems: "center",
    gap: 4,
  },
  teamEmblemLarge: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.surfaceContainerHighest,
    borderWidth: 2,
    borderColor: colors.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  teamEmblemLargeText: {
    fontFamily: fontFamily.display,
    fontSize: 22,
    color: colors.primaryContainer,
  },
  teamNameTitle: {
    fontFamily: fontFamily.headline,
    textAlign: "center",
    marginTop: 2,
  },
  captainRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  captainMiniBadge: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "rgba(195, 244, 0, 0.15)",
    borderWidth: 1,
    borderColor: colors.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  captainMiniText: {
    fontFamily: fontFamily.headline,
    fontSize: 9,
    color: colors.primaryContainer,
  },
  matchupCenter: {
    alignItems: "center",
    paddingHorizontal: spacing.sm,
    gap: 6,
  },
  vsPillLarge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: colors.surfaceContainerHighest,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  vsPillLargeText: {
    fontFamily: fontFamily.headline,
    fontSize: 14,
    color: colors.onSurfaceVariant,
  },
  algiersKickoffBadge: {
    fontFamily: fontFamily.stats,
    fontSize: 14,
    color: colors.primaryContainer,
    fontWeight: "700",
  },
  infoCard: {
    padding: spacing.md,
  },
  cardSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingBottom: spacing.xs,
  },
  scheduleGrid: {
    flexDirection: "row",
    marginTop: spacing.sm,
    gap: spacing.md,
  },
  scheduleCol: {
    flex: 1,
  },
  pitchPillsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: spacing.sm,
  },
  subtlePill: {
    backgroundColor: colors.surfaceContainerHighest,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.sm,
  },
  subtlePillText: {
    fontFamily: fontFamily.stats,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  mapActionsRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  bookingDetailsRow: {
    flexDirection: "row",
    marginTop: spacing.sm,
    gap: spacing.md,
  },
  shareCard: {
    padding: spacing.md,
  },
  captainCtaCard: {
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.primaryContainer,
  },
  captainCtaHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  captainIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(195, 244, 0, 0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  lineupSection: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  lineupHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  lineupTabs: {
    flexDirection: "row",
    backgroundColor: colors.surfaceContainerHigh,
    padding: 4,
    borderRadius: radii.md,
    gap: 4,
  },
  lineupTabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.sm,
  },
  lineupTabBtnActive: {
    backgroundColor: colors.primaryContainer,
  },
  lineupTabText: {
    fontFamily: fontFamily.headline,
    fontSize: 12,
    color: colors.onSurfaceVariant,
  },
  lineupTabTextActive: {
    color: colors.onPrimary,
  },
  formationBoardWrapper: {
    backgroundColor: colors.surfaceContainerHigh,
    borderRadius: radii.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  formationCodeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: spacing.xs,
  },
  cardsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    justifyContent: "center",
  },
  cardContainer: {
    marginVertical: 4,
  },
  emptyLineupCard: {
    alignItems: "center",
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  modalScreen: {
    flex: 1,
    backgroundColor: colors.bgBase,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceContainerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  modalScrollContent: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: 40,
  },
  modalError: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255, 84, 73, 0.12)",
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.sm,
    padding: spacing.sm,
  },
  instructionBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surfaceContainerHigh,
    padding: spacing.sm,
    borderRadius: radii.sm,
  },
  modalPitchWrap: {
    backgroundColor: colors.surfaceContainerHigh,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  pickerCard: {
    padding: spacing.sm,
  },
  pickerHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.xs,
  },
  clearSlotBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: colors.surfaceContainerHighest,
    borderRadius: radii.sm,
  },
  clearSlotText: {
    fontFamily: fontFamily.headline,
    fontSize: 10,
    color: colors.danger,
  },
  playerPickerList: {
    gap: 6,
    marginTop: 6,
  },
  playerPickerItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surfaceContainerHigh,
    padding: 8,
    borderRadius: radii.sm,
  },
  playerPickerItemActive: {
    borderWidth: 1,
    borderColor: colors.primaryContainer,
  },
  cancelActionCard: {
    backgroundColor: "rgba(255, 84, 73, 0.06)",
    borderColor: "rgba(255, 84, 73, 0.25)",
    borderWidth: 1,
  },
  cancelHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
});
