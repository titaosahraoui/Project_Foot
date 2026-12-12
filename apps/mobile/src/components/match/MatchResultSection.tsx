import { useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  MatchDetail,
  MatchResultSubmitterRole,
  MatchResultViewerState,
  ResultVerificationMethod,
} from "@footconnect/shared";
import { colors, radii, spacing } from "@footconnect/ui";
import { Badge, Button, Card, Icon, Text } from "../legacy";
import { useAuth } from "../../lib/auth-context";
import { api } from "../../lib/api";
import { useIdempotencyKey } from "../../lib/idempotency";
import { formatAlgiersDateTime } from "../../lib/algiers-time";
import { formatRatingMovement } from "../../lib/competition-ui";
import { fontFamily } from "../../theme/fonts";

export interface MatchResultSectionProps {
  match: MatchDetail;
  onUpdated?: () => void;
}

export function MatchResultSection({ match, onUpdated }: MatchResultSectionProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { idempotencyKey, resetKey } = useIdempotencyKey();

  // Score state (0 - 99)
  const [homeScore, setHomeScore] = useState<number>(0);
  const [awayScore, setAwayScore] = useState<number>(0);
  const [isSubmittingScore, setIsSubmittingScore] = useState(false);
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [scoreSuccess, setScoreSuccess] = useState<string | null>(null);

  // Dispute form state (1 - 500 chars)
  const [disputeReason, setDisputeReason] = useState("");
  const [isSubmittingDispute, setIsSubmittingDispute] = useState(false);
  const [disputeError, setDisputeError] = useState<string | null>(null);
  const [disputeSuccess, setDisputeSuccess] = useState<string | null>(null);

  // Query viewer-aware match result status
  const {
    data: resultStatus,
    isLoading,
    refetch: refetchResultStatus,
  } = useQuery<MatchResultViewerState>({
    queryKey: ["match-result-status", match.id],
    queryFn: () => api.getMatchResultStatus(match.id),
    enabled: !!match.id,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (
        data &&
        (data.status === "CONSENSUS_PENDING" ||
          data.consensusWindow?.status === "OPEN" ||
          (!data.result && data.status !== "DISPUTED" && data.status !== "CANCELLED"))
      ) {
        return 10000;
      }
      return false;
    },
  });

  // Query team rating histories when match is verified
  const isVerified = resultStatus?.result != null || match.status === "VERIFIED";

  const { data: homeHistoryData } = useQuery({
    queryKey: ["team-rating-history", match.homeTeamId],
    queryFn: () => api.getTeamRatingHistory(match.homeTeamId, { page: 1, pageSize: 50 }),
    enabled: isVerified,
  });

  const { data: awayHistoryData } = useQuery({
    queryKey: ["team-rating-history", match.awayTeamId],
    queryFn: () => api.getTeamRatingHistory(match.awayTeamId, { page: 1, pageSize: 50 }),
    enabled: isVerified,
  });

  const homeRatingHistory = homeHistoryData?.items?.find((h) => h.matchId === match.id);
  const awayRatingHistory = awayHistoryData?.items?.find((h) => h.matchId === match.id);

  const isHomeCaptain = match.homeCaptainId === user?.id;
  const isAwayCaptain = match.awayCaptainId === user?.id;
  const isPitchOwner = match.pitchOwnerId === user?.id;
  const isCaptain = isHomeCaptain || isAwayCaptain;

  const viewerRole: MatchResultSubmitterRole | null =
    resultStatus?.viewerRole ??
    (isHomeCaptain
      ? "HOME_CAPTAIN"
      : isAwayCaptain
        ? "AWAY_CAPTAIN"
        : isPitchOwner
          ? "PITCH_OWNER"
          : null);

  const canSubmit =
    viewerRole !== null &&
    resultStatus !== undefined &&
    !resultStatus.hasViewerSubmitted &&
    match.status !== "CANCELLED";

  const handleScoreSubmit = async () => {
    if (homeScore < 0 || homeScore > 99 || awayScore < 0 || awayScore > 99) {
      setScoreError("Scores must be numbers between 0 and 99.");
      return;
    }

    setIsSubmittingScore(true);
    setScoreError(null);
    setScoreSuccess(null);

    try {
      await api.submitMatchResult(
        match.id,
        { homeScore, awayScore },
        idempotencyKey,
      );

      setScoreSuccess("Match score submitted successfully!");
      resetKey();

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["match-result-status", match.id] }),
        queryClient.invalidateQueries({ queryKey: ["match", match.id] }),
      ]);
      onUpdated?.();
    } catch (err: unknown) {
      // Refresh match result status and match to handle stale state
      void Promise.all([
        refetchResultStatus(),
        queryClient.invalidateQueries({ queryKey: ["match", match.id] }),
      ]);
      onUpdated?.();

      // Keep inputs and same idempotency key for safe retry
      setScoreError(
        err instanceof Error
          ? err.message
          : "Failed to submit score. State has been refreshed.",
      );
    } finally {
      setIsSubmittingScore(false);
    }
  };

  const handleDisputeSubmit = async () => {
    if (!disputeReason.trim()) {
      setDisputeError("Please enter a dispute reason (1 to 500 characters).");
      return;
    }

    setIsSubmittingDispute(true);
    setDisputeError(null);
    setDisputeSuccess(null);

    try {
      await api.disputeMatchResult(match.id, {
        reason: disputeReason.trim(),
      });

      setDisputeSuccess("Dispute submitted. Fixture escalated to Admin Review.");
      setDisputeReason("");

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["match-result-status", match.id] }),
        queryClient.invalidateQueries({ queryKey: ["match", match.id] }),
      ]);
      onUpdated?.();
    } catch (err: unknown) {
      // Refresh match result status and match to handle stale state
      void Promise.all([
        refetchResultStatus(),
        queryClient.invalidateQueries({ queryKey: ["match", match.id] }),
      ]);
      onUpdated?.();

      setDisputeError(
        err instanceof Error
          ? err.message
          : "Failed to submit dispute. State has been refreshed.",
      );
    } finally {
      setIsSubmittingDispute(false);
    }
  };

  const isConsensusClosed =
    resultStatus?.result !== null && resultStatus?.result !== undefined
      ? true
      : resultStatus?.status === "VERIFIED" || resultStatus?.status === "DISPUTED";

  const isMajorityWindowOpen =
    resultStatus?.consensusWindow?.status === "OPEN" && !resultStatus.result;

  const isDissentingViewer =
    resultStatus?.consensusWindow &&
    viewerRole === resultStatus.consensusWindow.dissentingRole;

  const renderConsensusLabel = (
    verificationMethod?: ResultVerificationMethod | null,
    isDisputed?: boolean,
    isMajorityPending?: boolean,
  ) => {
    if (isDisputed) {
      return (
        <View style={[styles.statusBadge, styles.statusBadgeDanger]}>
          <Text style={[styles.statusBadgeText, styles.statusBadgeTextDanger]}>
            DISPUTED
          </Text>
        </View>
      );
    }

    if (isMajorityPending) {
      return (
        <View style={[styles.statusBadge, styles.statusBadgeAmber]}>
          <Text style={[styles.statusBadgeText, styles.statusBadgeTextAmber]}>
            MAJORITY_PENDING
          </Text>
        </View>
      );
    }

    switch (verificationMethod) {
      case "UNANIMOUS":
        return (
          <View style={[styles.statusBadge, styles.statusBadgeWin]}>
            <Text style={[styles.statusBadgeText, styles.statusBadgeTextWin]}>
              UNANIMOUS
            </Text>
          </View>
        );
      case "CAPTAINS_AGREED":
        return (
          <View style={[styles.statusBadge, styles.statusBadgeLime]}>
            <Text style={[styles.statusBadgeText, styles.statusBadgeTextLime]}>
              CAPTAINS_AGREED
            </Text>
          </View>
        );
      case "MAJORITY":
        return (
          <View style={[styles.statusBadge, styles.statusBadgeLime]}>
            <Text style={[styles.statusBadgeText, styles.statusBadgeTextLime]}>
              MAJORITY
            </Text>
          </View>
        );
      case "ADMIN_RESOLVED":
        return (
          <View style={[styles.statusBadge, styles.statusBadgeSky]}>
            <Text style={[styles.statusBadgeText, styles.statusBadgeTextSky]}>
              ADMIN_RESOLVED
            </Text>
          </View>
        );
      default:
        return null;
    }
  };

  const getRoleDisplayName = (role: MatchResultSubmitterRole) => {
    switch (role) {
      case "HOME_CAPTAIN":
        return `${match.homeTeam.name} Captain`;
      case "AWAY_CAPTAIN":
        return `${match.awayTeam.name} Captain`;
      case "PITCH_OWNER":
        return "Pitch Facility Owner";
      default:
        return role;
    }
  };

  return (
    <Card padded style={styles.container}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <View style={styles.headerSubtitleRow}>
            <Icon name="award" size={14} color={colors.primaryContainer} />
            <Text variant="caption" color={colors.primaryContainer} style={styles.headerSubtitle}>
              THREE-PARTY RESULT CONSENSUS
            </Text>
          </View>
          <Text variant="headlineMd" color={colors.primary} style={styles.headerTitle}>
            MATCH RESULT & SCORE
          </Text>
        </View>

        {renderConsensusLabel(
          resultStatus?.result?.verificationMethod,
          resultStatus?.status === "DISPUTED" || resultStatus?.dispute?.status === "OPEN",
          isMajorityWindowOpen,
        )}
      </View>

      {/* Loading state */}
      {isLoading && (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={colors.primaryContainer} />
          <Text variant="caption" color={colors.onSurfaceVariant} style={{ marginTop: 8 }}>
            Synchronizing consensus status…
          </Text>
        </View>
      )}

      {/* 1. BEFORE SUBMISSION: Score Entry Form (NO scores shown) */}
      {!isLoading && canSubmit && (
        <View style={styles.sectionWrap}>
          <View style={styles.calloutCard}>
            <Icon name="info" size={18} color={colors.primaryContainer} />
            <View style={{ flex: 1 }}>
              <Text variant="labelSm" color={colors.onSurface} style={{ fontWeight: "700" }}>
                CAPTAIN SCORE SUBMISSION
              </Text>
              <Text variant="caption" color={colors.onSurfaceVariant} style={{ marginTop: 2 }}>
                Enter the final score for your fixture. To ensure unprompted verification,
                other scores remain hidden until your score is submitted.
              </Text>
              <Text variant="caption" color={colors.primaryContainer} style={{ marginTop: 4 }}>
                Progress: {resultStatus?.submittedRoleCount ?? 0} of 3 parties submitted
              </Text>
            </View>
          </View>

          {scoreError && (
            <View style={styles.errorBanner}>
              <Icon name="alert-triangle" size={16} color={colors.danger} />
              <Text variant="caption" color={colors.danger} style={{ flex: 1 }}>
                {scoreError}
              </Text>
            </View>
          )}

          {scoreSuccess && (
            <View style={styles.successBanner}>
              <Icon name="zap" size={16} color={colors.win} />
              <Text variant="caption" color={colors.win} style={{ flex: 1 }}>
                {scoreSuccess}
              </Text>
            </View>
          )}

          {/* Stepper score inputs */}
          <View style={styles.scoresGrid}>
            {/* Home Score */}
            <View style={styles.teamScoreBox}>
              <Text variant="labelSm" color={colors.onSurface} numberOfLines={1} style={styles.teamNameText}>
                {match.homeTeam.name.toUpperCase()}
              </Text>
              <Text variant="overline" color={colors.onSurfaceVariant}>
                HOME
              </Text>
              <View style={styles.stepperRow}>
                <TouchableOpacity
                  style={[styles.stepperBtn, (isSubmittingScore || homeScore <= 0) && styles.btnDisabled]}
                  onPress={() => setHomeScore((prev) => Math.max(0, prev - 1))}
                  disabled={isSubmittingScore || homeScore <= 0}
                  accessibilityLabel="Decrease home score"
                >
                  <Text style={styles.stepperBtnText}>-</Text>
                </TouchableOpacity>

                <TextInput
                  keyboardType="number-pad"
                  maxLength={2}
                  value={String(homeScore)}
                  onChangeText={(txt) => {
                    const parsed = parseInt(txt, 10);
                    setHomeScore(isNaN(parsed) ? 0 : Math.max(0, Math.min(99, parsed)));
                  }}
                  editable={!isSubmittingScore}
                  style={styles.scoreInput}
                />

                <TouchableOpacity
                  style={[styles.stepperBtn, (isSubmittingScore || homeScore >= 99) && styles.btnDisabled]}
                  onPress={() => setHomeScore((prev) => Math.min(99, prev + 1))}
                  disabled={isSubmittingScore || homeScore >= 99}
                  accessibilityLabel="Increase home score"
                >
                  <Text style={styles.stepperBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Away Score */}
            <View style={styles.teamScoreBox}>
              <Text variant="labelSm" color={colors.onSurface} numberOfLines={1} style={styles.teamNameText}>
                {match.awayTeam.name.toUpperCase()}
              </Text>
              <Text variant="overline" color={colors.onSurfaceVariant}>
                AWAY
              </Text>
              <View style={styles.stepperRow}>
                <TouchableOpacity
                  style={[styles.stepperBtn, (isSubmittingScore || awayScore <= 0) && styles.btnDisabled]}
                  onPress={() => setAwayScore((prev) => Math.max(0, prev - 1))}
                  disabled={isSubmittingScore || awayScore <= 0}
                  accessibilityLabel="Decrease away score"
                >
                  <Text style={styles.stepperBtnText}>-</Text>
                </TouchableOpacity>

                <TextInput
                  keyboardType="number-pad"
                  maxLength={2}
                  value={String(awayScore)}
                  onChangeText={(txt) => {
                    const parsed = parseInt(txt, 10);
                    setAwayScore(isNaN(parsed) ? 0 : Math.max(0, Math.min(99, parsed)));
                  }}
                  editable={!isSubmittingScore}
                  style={styles.scoreInput}
                />

                <TouchableOpacity
                  style={[styles.stepperBtn, (isSubmittingScore || awayScore >= 99) && styles.btnDisabled]}
                  onPress={() => setAwayScore((prev) => Math.min(99, prev + 1))}
                  disabled={isSubmittingScore || awayScore >= 99}
                  accessibilityLabel="Increase away score"
                >
                  <Text style={styles.stepperBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* Submit Button */}
          <Button
            label={isSubmittingScore ? "SUBMITTING SCORE…" : "SUBMIT MATCH SCORE"}
            size="md"
            glow
            loading={isSubmittingScore}
            disabled={isSubmittingScore}
            icon={<Icon name="award" size={16} color={colors.onPrimary} />}
            onPress={handleScoreSubmit}
            style={{ marginTop: spacing.xs }}
          />
        </View>
      )}

      {/* 2. AFTER SUBMISSION (and consensus NOT closed): Show ONLY actor's score */}
      {!isLoading && resultStatus?.hasViewerSubmitted && !isConsensusClosed && (
        <View style={styles.sectionWrap}>
          <View style={styles.submittedScoreCard}>
            <View style={styles.submittedBadgeRow}>
              <Icon name="zap" size={14} color={colors.win} />
              <Text variant="labelSm" color={colors.win} style={{ fontWeight: "700" }}>
                YOUR SUBMITTED SCORE
              </Text>
            </View>

            <View style={styles.scoreDisplayRow}>
              <View style={styles.scoreTeamCol}>
                <Text variant="titleM" color={colors.onSurface} numberOfLines={1}>
                  {match.homeTeam.name}
                </Text>
                <Text variant="caption" color={colors.onSurfaceVariant}>Home</Text>
              </View>

              <View style={styles.scoreDigitsBox}>
                <Text style={styles.scoreDigitsText}>
                  {resultStatus.mySubmission?.homeScore} - {resultStatus.mySubmission?.awayScore}
                </Text>
              </View>

              <View style={styles.scoreTeamCol}>
                <Text variant="titleM" color={colors.onSurface} numberOfLines={1}>
                  {match.awayTeam.name}
                </Text>
                <Text variant="caption" color={colors.onSurfaceVariant}>Away</Text>
              </View>
            </View>

            <View style={styles.hiddenNoticeBox}>
              <Text variant="caption" color={colors.onSurfaceVariant} style={{ textAlign: "center" }}>
                🔒 Other parties' scores remain hidden until consensus closes.
                {"\n"}Submissions: {resultStatus.submittedRoleCount} of 3 completed.
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* 3. MAJORITY_PENDING WINDOW: 2-of-3 agreement with 24-hour review */}
      {!isLoading && isMajorityWindowOpen && resultStatus?.consensusWindow && (
        <View style={styles.sectionWrap}>
          <View style={styles.majorityWindowCard}>
            <View style={styles.majorityHeaderRow}>
              <Icon name="clock" size={16} color={colors.draw} />
              <Text variant="labelSm" color={colors.draw} style={{ fontWeight: "700", flex: 1 }}>
                MAJORITY SCORE PROPOSED (24H REVIEW)
              </Text>
            </View>

            <Text variant="caption" color={colors.onSurfaceVariant} style={{ marginTop: 4 }}>
              Two parties agree on this score. Automatically verifies unless disputed before:
              {"\n"}
              <Text color={colors.onSurface} style={{ fontWeight: "700" }}>
                {formatAlgiersDateTime(
                  typeof resultStatus.consensusWindow.closesAt === "string"
                    ? resultStatus.consensusWindow.closesAt
                    : resultStatus.consensusWindow.closesAt.toISOString(),
                )}
              </Text>
            </Text>

            <View style={styles.proposedScoreBox}>
              <Text style={styles.proposedScoreText}>
                {resultStatus.consensusWindow.proposedHomeScore} -{" "}
                {resultStatus.consensusWindow.proposedAwayScore}
              </Text>
            </View>

            {/* Dissenting Role Dispute Action */}
            {isDissentingViewer && (
              <View style={styles.disputeSection}>
                <Text variant="labelSm" color={colors.danger} style={{ fontWeight: "700" }}>
                  ⚖️ YOU ARE THE DISSENTING ROLE. DISPUTE THIS SCORE:
                </Text>

                {disputeError && (
                  <View style={styles.errorBanner}>
                    <Icon name="alert-triangle" size={14} color={colors.danger} />
                    <Text variant="caption" color={colors.danger} style={{ flex: 1 }}>
                      {disputeError}
                    </Text>
                  </View>
                )}

                {disputeSuccess && (
                  <View style={styles.successBanner}>
                    <Icon name="zap" size={14} color={colors.win} />
                    <Text variant="caption" color={colors.win} style={{ flex: 1 }}>
                      {disputeSuccess}
                    </Text>
                  </View>
                )}

                <TextInput
                  value={disputeReason}
                  onChangeText={setDisputeReason}
                  placeholder="Explain why this proposed score is incorrect (1-500 chars)…"
                  placeholderTextColor={colors.onSurfaceVariant}
                  multiline
                  numberOfLines={3}
                  maxLength={500}
                  editable={!isSubmittingDispute}
                  style={styles.disputeTextInput}
                />

                <Button
                  label={isSubmittingDispute ? "DISPUTING…" : "DISPUTE PROPOSED SCORE"}
                  variant="danger"
                  size="sm"
                  loading={isSubmittingDispute}
                  disabled={isSubmittingDispute || !disputeReason.trim()}
                  onPress={handleDisputeSubmit}
                  style={{ marginTop: spacing.xs }}
                />
              </View>
            )}
          </View>
        </View>
      )}

      {/* 4. DISPUTED STATE: Match is disputed, awaiting admin review */}
      {!isLoading &&
        (resultStatus?.status === "DISPUTED" || resultStatus?.dispute?.status === "OPEN") &&
        !resultStatus?.result && (
          <View style={styles.sectionWrap}>
            <View style={styles.disputedCard}>
              <View style={styles.disputedHeaderRow}>
                <Icon name="alert-triangle" size={18} color={colors.danger} />
                <Text variant="labelSm" color={colors.danger} style={{ fontWeight: "700", flex: 1 }}>
                  MATCH DISPUTED — ESCALATED TO ADMIN REVIEW
                </Text>
              </View>

              <Text variant="caption" color={colors.onSurfaceVariant} style={{ marginTop: 4 }}>
                Three-party agreement could not be reached. A FootConnect administrator will review
                records and adjudicate the final verified result.
              </Text>

              {resultStatus?.dispute?.reason && (
                <View style={styles.disputeReasonBox}>
                  <Text variant="caption" color={colors.danger} style={{ fontWeight: "700" }}>
                    Reason given:
                  </Text>
                  <Text variant="caption" color={colors.onSurface} style={{ marginTop: 2 }}>
                    "{resultStatus.dispute.reason}"
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}

      {/* 5. VERIFIED CONSENSUS CLOSED: Show verified score and breakdown of all submissions */}
      {!isLoading && resultStatus?.result && (
        <View style={styles.sectionWrap}>
          <View style={styles.verifiedCard}>
            <Text variant="overline" color={colors.win} style={{ textAlign: "center" }}>
              OFFICIAL VERIFIED SCORE ({resultStatus.result.verificationMethod})
            </Text>

            <View style={styles.verifiedScoreRow}>
              <View style={styles.scoreTeamCol}>
                <Text variant="titleM" color={colors.onSurface} numberOfLines={1}>
                  {match.homeTeam.name}
                </Text>
              </View>

              <View style={styles.verifiedDigitsBox}>
                <Text style={styles.verifiedDigitsText}>
                  {resultStatus.result.homeScore} - {resultStatus.result.awayScore}
                </Text>
              </View>

              <View style={styles.scoreTeamCol}>
                <Text variant="titleM" color={colors.onSurface} numberOfLines={1}>
                  {match.awayTeam.name}
                </Text>
              </View>
            </View>

            <Text variant="caption" color={colors.onSurfaceVariant} style={{ textAlign: "center", marginTop: 4 }}>
              Verified:{" "}
              {formatAlgiersDateTime(
                typeof resultStatus.result.verifiedAt === "string"
                  ? resultStatus.result.verifiedAt
                  : resultStatus.result.verifiedAt.toISOString(),
              )}
            </Text>

            {/* Rating Movement for Home and Away */}
            {homeRatingHistory && awayRatingHistory && (
              <View style={styles.ratingMovementCard}>
                <Text variant="overline" color={colors.primaryContainer} style={{ letterSpacing: 0.5, marginBottom: 4 }}>
                  OFFICIAL RATING MOVEMENT (ELO)
                </Text>
                {(() => {
                  const hm = formatRatingMovement(
                    homeRatingHistory.ratingBefore,
                    homeRatingHistory.ratingChange,
                    homeRatingHistory.ratingAfter,
                  );
                  const am = formatRatingMovement(
                    awayRatingHistory.ratingBefore,
                    awayRatingHistory.ratingChange,
                    awayRatingHistory.ratingAfter,
                  );

                  return (
                    <View style={{ gap: 6 }}>
                      <View style={styles.teamMovementRow}>
                        <Text variant="labelSm" color={colors.onSurface} numberOfLines={1} style={{ flex: 1 }}>
                          {match.homeTeam.name}:
                        </Text>
                        <Text style={styles.movementText}>
                          {hm.before}
                          <Text style={{ color: colors.textMuted }}> → </Text>
                          <Text
                            style={{
                              color:
                                hm.tone === "win"
                                  ? colors.secondaryContainer
                                  : hm.tone === "loss"
                                    ? colors.danger
                                    : colors.draw,
                              fontWeight: "700",
                            }}
                          >
                            {hm.formattedDelta}
                          </Text>
                          <Text style={{ color: colors.textMuted }}> → </Text>
                          {hm.after}
                        </Text>
                      </View>

                      <View style={styles.teamMovementRow}>
                        <Text variant="labelSm" color={colors.onSurface} numberOfLines={1} style={{ flex: 1 }}>
                          {match.awayTeam.name}:
                        </Text>
                        <Text style={styles.movementText}>
                          {am.before}
                          <Text style={{ color: colors.textMuted }}> → </Text>
                          <Text
                            style={{
                              color:
                                am.tone === "win"
                                  ? colors.secondaryContainer
                                  : am.tone === "loss"
                                    ? colors.danger
                                    : colors.draw,
                              fontWeight: "700",
                            }}
                          >
                            {am.formattedDelta}
                          </Text>
                          <Text style={{ color: colors.textMuted }}> → </Text>
                          {am.after}
                        </Text>
                      </View>
                    </View>
                  );
                })()}
              </View>
            )}
          </View>

          {/* All Submissions Breakdown */}
          {resultStatus.allSubmissions && resultStatus.allSubmissions.length > 0 && (
            <View style={styles.submissionsBreakdownWrap}>
              <Text variant="labelSm" color={colors.onSurfaceVariant} style={{ letterSpacing: 0.5 }}>
                RECORDED PARTY SUBMISSIONS
              </Text>

              {resultStatus.allSubmissions.map((sub) => (
                <View key={sub.id} style={styles.submissionRow}>
                  <View style={{ flex: 1 }}>
                    <Text variant="labelSm" color={colors.primaryContainer} style={{ fontWeight: "700" }}>
                      {getRoleDisplayName(sub.role)}
                    </Text>
                    <Text variant="caption" color={colors.onSurfaceVariant}>
                      {formatAlgiersDateTime(
                        typeof sub.submittedAt === "string"
                          ? sub.submittedAt
                          : sub.submittedAt.toISOString(),
                      )}
                    </Text>
                  </View>
                  <Text variant="titleM" color={colors.onSurface}>
                    {sub.homeScore} - {sub.awayScore}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {/* Non-participant viewer notice */}
      {!isLoading && !canSubmit && !resultStatus?.hasViewerSubmitted && !isConsensusClosed && (
        <View style={styles.nonParticipantBox}>
          <Text variant="caption" color={colors.onSurfaceVariant} style={{ textAlign: "center" }}>
            Score verification in progress ({resultStatus?.submittedRoleCount ?? 0} of 3 submitted).
            Scores are private until consensus is reached.
          </Text>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface1,
    borderRadius: radii.xl,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    marginTop: spacing.md,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  headerSubtitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  headerSubtitle: {
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  headerTitle: {
    marginTop: 2,
  },
  loadingBox: {
    paddingVertical: spacing.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionWrap: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  calloutCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: colors.surface2,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 84, 73, 0.15)",
    borderColor: "rgba(255, 84, 73, 0.3)",
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0, 253, 147, 0.15)",
    borderColor: "rgba(0, 253, 147, 0.3)",
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  scoresGrid: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  teamScoreBox: {
    flex: 1,
    backgroundColor: colors.surface2,
    borderRadius: radii.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: "center",
  },
  teamNameText: {
    fontWeight: "700",
    textAlign: "center",
  },
  stepperRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  stepperBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.surface3,
    alignItems: "center",
    justifyContent: "center",
  },
  btnDisabled: {
    opacity: 0.3,
  },
  stepperBtnText: {
    color: colors.textPrimary,
    fontSize: 22,
    fontWeight: "bold",
    fontFamily: fontFamily.stats,
  },
  scoreInput: {
    width: 50,
    height: 44,
    backgroundColor: colors.surface1,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    textAlign: "center",
    color: colors.primaryContainer,
    fontSize: 22,
    fontFamily: fontFamily.headline,
    fontWeight: "bold",
  },
  submittedScoreCard: {
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: "rgba(0, 253, 147, 0.3)",
  },
  submittedBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  scoreDisplayRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.xs,
  },
  scoreTeamCol: {
    flex: 1,
    alignItems: "center",
  },
  scoreDigitsBox: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.md,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  scoreDigitsText: {
    fontFamily: fontFamily.headline,
    fontSize: 28,
    fontWeight: "900",
    color: colors.primaryContainer,
  },
  hiddenNoticeBox: {
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  majorityWindowCard: {
    backgroundColor: "rgba(255, 178, 0, 0.1)",
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: "rgba(255, 178, 0, 0.3)",
  },
  majorityHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  proposedScoreBox: {
    alignSelf: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    borderRadius: radii.md,
    backgroundColor: "rgba(0,0,0,0.4)",
    borderWidth: 1,
    borderColor: "rgba(255, 178, 0, 0.4)",
    marginTop: spacing.sm,
  },
  proposedScoreText: {
    fontFamily: fontFamily.headline,
    fontSize: 26,
    fontWeight: "900",
    color: colors.draw,
  },
  disputeSection: {
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 178, 0, 0.2)",
    gap: spacing.xs,
  },
  disputeTextInput: {
    backgroundColor: colors.surface2,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    color: colors.textPrimary,
    padding: spacing.sm,
    fontSize: 13,
    textAlignVertical: "top",
    marginTop: spacing.xs,
  },
  disputedCard: {
    backgroundColor: "rgba(255, 84, 73, 0.1)",
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: "rgba(255, 84, 73, 0.3)",
  },
  disputedHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  disputeReasonBox: {
    backgroundColor: "rgba(0,0,0,0.4)",
    borderRadius: radii.md,
    padding: spacing.sm,
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: "rgba(255, 84, 73, 0.2)",
  },
  verifiedCard: {
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: "rgba(0, 253, 147, 0.4)",
  },
  verifiedScoreRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginVertical: spacing.sm,
  },
  verifiedDigitsBox: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    borderRadius: radii.md,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: "rgba(0, 253, 147, 0.5)",
  },
  verifiedDigitsText: {
    fontFamily: fontFamily.headline,
    fontSize: 32,
    fontWeight: "900",
    color: colors.win,
  },
  submissionsBreakdownWrap: {
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  submissionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface2,
    borderRadius: radii.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  nonParticipantBox: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.surface2,
    borderRadius: radii.md,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  statusBadgeWin: {
    backgroundColor: "rgba(0, 253, 147, 0.15)",
    borderColor: "rgba(0, 253, 147, 0.4)",
  },
  statusBadgeLime: {
    backgroundColor: "rgba(195, 244, 0, 0.15)",
    borderColor: "rgba(195, 244, 0, 0.4)",
  },
  statusBadgeAmber: {
    backgroundColor: "rgba(255, 178, 0, 0.15)",
    borderColor: "rgba(255, 178, 0, 0.4)",
  },
  statusBadgeDanger: {
    backgroundColor: "rgba(255, 84, 73, 0.15)",
    borderColor: "rgba(255, 84, 73, 0.4)",
  },
  statusBadgeSky: {
    backgroundColor: "rgba(56, 189, 248, 0.15)",
    borderColor: "rgba(56, 189, 248, 0.4)",
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: "bold",
    fontFamily: fontFamily.stats,
  },
  statusBadgeTextWin: {
    color: colors.win,
  },
  statusBadgeTextLime: {
    color: colors.primaryContainer,
  },
  statusBadgeTextAmber: {
    color: colors.draw,
  },
  statusBadgeTextDanger: {
    color: colors.danger,
  },
  statusBadgeTextSky: {
    color: "#38bdf8",
  },
  ratingMovementCard: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  teamMovementRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  movementText: {
    fontFamily: fontFamily.stats,
    fontSize: 13,
    color: colors.onSurface,
  },
});
