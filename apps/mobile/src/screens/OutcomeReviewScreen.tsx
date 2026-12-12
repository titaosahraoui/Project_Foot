import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type {
  BookingOutcomeDispute,
  BookingTeamOutcome,
  TeamReliabilitySummary,
} from "@footconnect/shared";
import { colors, radii, spacing } from "@footconnect/ui";
import { Badge, Button, Card, Icon, Text } from "../components/legacy";
import { api } from "../lib/api";
import { formatAlgiersDateTime } from "../lib/algiers-time";
import type { PlayStackParamList } from "../navigation";
import { fontFamily } from "../theme/fonts";

type Props = NativeStackScreenProps<PlayStackParamList, "OutcomeReview">;

interface ExtendedOutcome extends BookingTeamOutcome {
  team?: {
    id: string;
    name: string;
  };
  outcomeReport?: {
    reportedAt: string;
    notes?: string | null;
  };
  dispute?: BookingOutcomeDispute | null;
}

export function OutcomeReviewScreen({ route, navigation }: Props) {
  const { outcomeId } = route.params;
  const queryClient = useQueryClient();

  const [disputeReason, setDisputeReason] = useState("");
  const [showDisputeInput, setShowDisputeInput] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Fetch Team Outcome
  const {
    data: outcome,
    isLoading: isLoadingOutcome,
    refetch: refetchOutcome,
    isRefetching,
  } = useQuery<ExtendedOutcome>({
    queryKey: ["team-outcome", outcomeId],
    queryFn: () => api.getTeamOutcome(outcomeId),
    enabled: !!outcomeId,
  });

  // Fetch Team Reliability
  const { data: reliability, refetch: refetchReliability } = useQuery<TeamReliabilitySummary>({
    queryKey: ["team-reliability", outcome?.teamId],
    queryFn: () => api.getTeamReliability(outcome!.teamId),
    enabled: !!outcome?.teamId,
  });

  const onRefresh = async () => {
    await Promise.all([refetchOutcome(), refetchReliability()]);
  };

  const handleAccept = async () => {
    setIsProcessing(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await api.acceptTeamOutcome(outcomeId);
      setActionSuccess("Match outcome accepted and finalized! Reliability score updated.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["team-outcome", outcomeId] }),
        queryClient.invalidateQueries({ queryKey: ["team-reliability", outcome?.teamId] }),
        queryClient.invalidateQueries({ queryKey: ["viewer-action-queue"] }),
      ]);
    } catch (err: unknown) {
      // Refresh outcome and reliability on error to handle stale state
      void refetchOutcome();
      void refetchReliability();
      setActionError(
        err instanceof Error ? err.message : "Failed to accept outcome. Please try again.",
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const executeDispute = async () => {
    setIsProcessing(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await api.disputeTeamOutcome(outcomeId, { reason: disputeReason.trim() });
      setActionSuccess("Dispute submitted to FootConnect Admin for investigation.");
      setShowDisputeInput(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["team-outcome", outcomeId] }),
        queryClient.invalidateQueries({ queryKey: ["team-reliability", outcome?.teamId] }),
        queryClient.invalidateQueries({ queryKey: ["viewer-action-queue"] }),
      ]);
    } catch (err: unknown) {
      // Refresh outcome and reliability on error to handle stale state
      void refetchOutcome();
      void refetchReliability();
      // PRESERVE REASON INPUT ON ERROR: disputeReason remains intact in state
      setActionError(
        err instanceof Error ? err.message : "Failed to submit dispute. Reason input is preserved.",
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDispute = () => {
    if (!disputeReason.trim()) {
      setActionError("Please state a clear dispute reason (1 to 500 characters).");
      return;
    }

    Alert.alert(
      "Confirm Dispute Submission",
      "Disputing an outcome initiates an Admin investigation and puts the match on hold. Are you sure you want to dispute this report?",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Submit Dispute", style: "destructive", onPress: () => void executeDispute() },
      ],
    );
  };

  if (isLoadingOutcome) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator color={colors.primaryContainer} size="large" />
        <Text variant="labelSm" color={colors.onSurfaceVariant} style={styles.loadingText}>
          Loading Match Outcome.
        </Text>
      </View>
    );
  }

  if (!outcome) {
    return (
      <View style={styles.loadingContainer}>
        <Text variant="headlineMd" color={colors.error}>
          Outcome Not Found
        </Text>
        <Button
          label="Go Back"
          variant="secondary"
          onPress={() => navigation.goBack()}
          style={{ marginTop: spacing.md }}
        />
      </View>
    );
  }

  const isPending = outcome.state === "PENDING_RESPONSE";
  const deadline = new Date(outcome.responseDeadline);
  const now = new Date();
  const diffHours = (deadline.getTime() - now.getTime()) / (1000 * 60 * 60);
  const isDeadlinePassed = diffHours <= 0;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.keyboardRoot}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={onRefresh} />}
      >
        {/* Banner: Status and Deadline */}
        <Card
          style={[
            styles.bannerCard,
            outcome.state === "ACCEPTED"
              ? styles.acceptedBorder
              : outcome.state === "DISPUTED"
                ? styles.disputedBorder
                : styles.pendingBorder,
          ]}
        >
          <View style={styles.rowBetween}>
            <View>
              <Text variant="labelXs" color={colors.onSurfaceVariant} style={styles.monoLabel}>
                CURRENT STATE
              </Text>
              <Text variant="headlineMd" color={colors.onSurface}>
                {outcome.state.replace(/_/g, " ")}
              </Text>
            </View>

            <Badge
              tone={
                outcome.state === "ACCEPTED"
                  ? "win"
                  : outcome.state === "DISPUTED"
                    ? "loss"
                    : "brand"
              }
              label={outcome.state}
            />
          </View>

          {/* Response Deadline */}
          <View style={styles.deadlineRow}>
            <Text variant="labelXs" color={colors.onSurfaceVariant}>
              Response Deadline (24h window):
            </Text>
            <Text
              variant="labelSm"
              color={isDeadlinePassed ? colors.error : colors.primaryContainer}
              style={styles.monoText}
            >
              {formatAlgiersDateTime(outcome.responseDeadline)}{" "}
              {isDeadlinePassed ? "(EXPIRED)" : `(${diffHours.toFixed(1)}h remaining)`}
            </Text>
          </View>
        </Card>

        {/* Action Error Banner */}
        {actionError && (
          <View style={styles.errorBanner}>
            <Icon name="alert-triangle" size={18} color={colors.error} />
            <Text variant="bodySm" color={colors.error} style={{ flex: 1, marginLeft: spacing.xs }}>
              {actionError}
            </Text>
          </View>
        )}

        {/* Action Success Banner */}
        {actionSuccess && (
          <View style={styles.successBanner}>
            <Icon name="check" size={18} color={colors.primaryContainer} />
            <Text
              variant="bodySm"
              color={colors.primaryContainer}
              style={{ flex: 1, marginLeft: spacing.xs }}
            >
              {actionSuccess}
            </Text>
          </View>
        )}

        {/* Section 1: Original Pitch Owner Report */}
        <Card style={styles.card}>
          <Text variant="labelXs" color={colors.onSurfaceVariant} style={styles.monoLabel}>
            1. ORIGINAL REPORT (FROM PITCH OWNER)
          </Text>

          <View style={styles.reportDetailRow}>
            <Text variant="bodyMd" color={colors.onSurfaceVariant}>
              Reported Outcome:
            </Text>
            <Text variant="headlineMd" color={colors.primaryContainer}>
              {outcome.type}
            </Text>
          </View>

          {outcome.outcomeReport?.reportedAt && (
            <View style={styles.reportDetailRow}>
              <Text variant="bodySm" color={colors.onSurfaceVariant}>
                Reported Timestamp:
              </Text>
              <Text variant="bodySm" color={colors.onSurface} style={styles.monoText}>
                {formatAlgiersDateTime(outcome.outcomeReport.reportedAt)}
              </Text>
            </View>
          )}

          {outcome.outcomeReport?.notes ? (
            <View style={styles.notesBox}>
              <Text variant="labelXs" color={colors.onSurfaceVariant} style={{ marginBottom: 2 }}>
                Owner Notes:
              </Text>
              <Text variant="bodySm" color={colors.onSurface}>
                &quot;{outcome.outcomeReport.notes}&quot;
              </Text>
            </View>
          ) : null}
        </Card>

        {/* Section 2: Explicit Effect on Reliability System */}
        <Card style={styles.card}>
          <Text variant="labelXs" color={colors.primaryContainer} style={styles.monoLabel}>
            2. EXPLICIT EFFECT ON RELIABILITY
          </Text>

          <Text variant="bodySm" color={colors.onSurfaceVariant} style={{ marginTop: spacing.xs }}>
            Acceptance or dispute strictly governs your team&apos;s objective reliability calculation:
          </Text>

          <View style={styles.impactGrid}>
            <View style={styles.impactItem}>
              <Text variant="labelSm" color={colors.primaryContainer} style={styles.monoText}>
                COMPLETED
              </Text>
              <Text variant="labelXs" color={colors.onSurface}>
                +4 quarter-points (100% credit)
              </Text>
            </View>

            <View style={styles.impactItem}>
              <Text variant="labelSm" color={colors.surfaceTint} style={styles.monoText}>
                LATE CANCEL
              </Text>
              <Text variant="labelXs" color={colors.onSurface}>
                +1 quarter-point (25% credit)
              </Text>
            </View>

            <View style={styles.impactItem}>
              <Text variant="labelSm" color={colors.error} style={styles.monoText}>
                NO SHOW
              </Text>
              <Text variant="labelXs" color={colors.onSurface}>
                0 quarter-points (0% credit)
              </Text>
            </View>

            <View style={styles.impactItem}>
              <Text variant="labelSm" color={colors.onSurfaceVariant} style={styles.monoText}>
                OWNER CANCEL
              </Text>
              <Text variant="labelXs" color={colors.onSurface}>
                Excluded (neutral)
              </Text>
            </View>
          </View>

          <Text variant="bodySm" color={colors.onSurfaceVariant} style={{ marginTop: spacing.sm }}>
            Score Formula: round(100 × earnedQuarterPoints / (resolvedCount × 4)) for ≥ 3 matches.
          </Text>
        </Card>

        {/* Section 3: Current Team Reliability Counts */}
        <Card style={styles.card}>
          <View style={styles.rowBetween}>
            <Text variant="labelXs" color={colors.onSurfaceVariant} style={styles.monoLabel}>
              3. TEAM RELIABILITY STATS & COUNTS
            </Text>
            <Badge
              tone={
                reliability?.label === "RELIABLE"
                  ? "win"
                  : reliability?.label === "AT_RISK"
                    ? "loss"
                    : "brand"
              }
              label={`${reliability?.label ?? "NEW"} ${
                reliability?.percentage != null ? `(${reliability.percentage}%)` : ""
              }`}
            />
          </View>

          <View style={styles.countsRow}>
            <View style={styles.countBox}>
              <Text variant="labelXs" color={colors.onSurfaceVariant}>
                COMPLETED
              </Text>
              <Text variant="headlineMd" color={colors.onSurface}>
                {reliability?.completed ?? 0}
              </Text>
            </View>

            <View style={styles.countBox}>
              <Text variant="labelXs" color={colors.onSurfaceVariant}>
                LATE
              </Text>
              <Text variant="headlineMd" color={colors.surfaceTint}>
                {reliability?.lateCancellations ?? 0}
              </Text>
            </View>

            <View style={styles.countBox}>
              <Text variant="labelXs" color={colors.onSurfaceVariant}>
                NO SHOW
              </Text>
              <Text variant="headlineMd" color={colors.error}>
                {reliability?.noShows ?? 0}
              </Text>
            </View>

            <View style={styles.countBox}>
              <Text variant="labelXs" color={colors.onSurfaceVariant}>
                QPTS
              </Text>
              <Text variant="headlineMd" color={colors.primaryContainer}>
                {reliability?.earnedQuarterPoints ?? 0}
              </Text>
            </View>
          </View>
        </Card>

        {/* Dispute Evidence (If Disputed) */}
        {outcome.dispute && (
          <Card style={[styles.card, styles.disputedBorder]}>
            <Text variant="labelXs" color={colors.error} style={styles.monoLabel}>
              ACTIVE DISPUTE EVIDENCE
            </Text>
            <View style={styles.notesBox}>
              <Text variant="labelXs" color={colors.onSurfaceVariant} style={{ marginBottom: 2 }}>
                Captain Dispute Reason:
              </Text>
              <Text variant="bodySm" color={colors.onSurface}>
                &quot;{outcome.dispute.reason}&quot;
              </Text>
            </View>
            <Text variant="labelXs" color={colors.onSurfaceVariant} style={{ marginTop: spacing.xs }}>
              Status: {outcome.dispute.status} · Submitted{" "}
              {formatAlgiersDateTime(outcome.dispute.createdAt)}
            </Text>
            {outcome.dispute.resolutionNotes && (
              <View style={[styles.notesBox, { marginTop: spacing.sm }]}>
                <Text variant="labelXs" color={colors.primaryContainer} style={{ marginBottom: 2 }}>
                  Admin Resolution Notes:
                </Text>
                <Text variant="bodySm" color={colors.onSurface}>
                  &quot;{outcome.dispute.resolutionNotes}&quot;
                </Text>
              </View>
            )}
          </Card>
        )}

        {/* Captain Action Panel (When PENDING_RESPONSE) */}
        {isPending && (
          <View style={styles.actionPanel}>
            {!showDisputeInput ? (
              <View style={styles.actionButtonsRow}>
                <View style={styles.flexButton}>
                  <Button
                    label="Dispute Outcome"
                    variant="ghost"
                    onPress={() => setShowDisputeInput(true)}
                    disabled={isProcessing}
                  />
                </View>

                <View style={styles.flexButton}>
                  <Button
                    label={isProcessing ? "Finalizing." : "Accept Outcome"}
                    variant="primary"
                    onPress={handleAccept}
                    disabled={isProcessing}
                  />
                </View>
              </View>
            ) : (
              /* Dispute Reason Form - Preserves input on error */
              <View style={styles.disputeForm}>
                <Text variant="labelSm" color={colors.onSurface} style={styles.monoLabel}>
                  State Dispute Reason (1-500 chars):
                </Text>
                <TextInput
                  value={disputeReason}
                  onChangeText={setDisputeReason}
                  placeholder="Explain why the owner's outcome is incorrect (e.g. attended match on time, pitch lights failed...)"
                  placeholderTextColor={colors.onSurfaceVariant}
                  multiline
                  numberOfLines={4}
                  maxLength={500}
                  style={styles.disputeInput}
                />
                <View style={styles.actionButtonsRow}>
                  <View style={styles.flexButton}>
                    <Button
                      label="Cancel"
                      variant="ghost"
                      onPress={() => setShowDisputeInput(false)}
                      disabled={isProcessing}
                    />
                  </View>
                  <View style={styles.flexButton}>
                    <Button
                      label={isProcessing ? "Submitting." : "Confirm Dispute"}
                      variant="danger"
                      onPress={handleDispute}
                      disabled={isProcessing || !disputeReason.trim()}
                    />
                  </View>
                </View>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboardRoot: {
    flex: 1,
    backgroundColor: colors.bgBase,
  },
  container: {
    flex: 1,
    backgroundColor: colors.bgBase,
  },
  contentContainer: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.bgBase,
    padding: spacing.xl,
  },
  loadingText: {
    marginTop: spacing.md,
  },
  bannerCard: {
    backgroundColor: colors.surfaceContainer,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  card: {
    backgroundColor: colors.surfaceContainer,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  pendingBorder: {
    borderLeftWidth: 4,
    borderLeftColor: colors.primaryContainer,
  },
  acceptedBorder: {
    borderLeftWidth: 4,
    borderLeftColor: colors.primaryContainer,
  },
  disputedBorder: {
    borderLeftWidth: 4,
    borderLeftColor: colors.error,
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  monoLabel: {
    fontFamily: fontFamily.stats,
    letterSpacing: 1,
    marginBottom: 4,
  },
  monoText: {
    fontFamily: fontFamily.stats,
  },
  deadlineRow: {
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  reportDetailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: spacing.xs,
  },
  notesBox: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  impactGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  impactItem: {
    flex: 1,
    minWidth: "45%",
    padding: spacing.xs,
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  countsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  countBox: {
    flex: 1,
    alignItems: "center",
    padding: spacing.xs,
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  actionPanel: {
    marginTop: spacing.sm,
  },
  actionButtonsRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  flexButton: {
    flex: 1,
  },
  disputeForm: {
    backgroundColor: colors.surfaceContainer,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.error,
  },
  disputeInput: {
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radii.sm,
    padding: spacing.sm,
    color: colors.onSurface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    fontFamily: fontFamily.body,
    fontSize: 14,
    minHeight: 80,
    textAlignVertical: "top",
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.sm,
    backgroundColor: "rgba(255, 84, 73, 0.15)",
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.error,
  },
  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.sm,
    backgroundColor: "rgba(0, 253, 147, 0.15)",
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.primaryContainer,
  },
});
