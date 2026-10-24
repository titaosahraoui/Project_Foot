"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  MatchDetail,
  MatchResultSubmitterRole,
  MatchResultViewerState,
  ResultVerificationMethod,
} from "@footconnect/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatAlgiersDateTime } from "@/lib/format-time";

interface MatchResultSectionProps {
  match: MatchDetail;
  onUpdated?: () => void;
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `key_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function MatchResultSection({ match, onUpdated }: MatchResultSectionProps) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  // Stable idempotency key for score submission
  const [submissionIdempotencyKey, setSubmissionIdempotencyKey] = useState<string>(() =>
    generateIdempotencyKey(),
  );

  // Score form states (0 - 99)
  const [homeScore, setHomeScore] = useState<number>(0);
  const [awayScore, setAwayScore] = useState<number>(0);
  const [isSubmittingScore, setIsSubmittingScore] = useState(false);
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [scoreSuccess, setScoreSuccess] = useState<string | null>(null);

  // Dispute form states (1 - 500 chars)
  const [disputeReason, setDisputeReason] = useState("");
  const [isSubmittingDispute, setIsSubmittingDispute] = useState(false);
  const [disputeError, setDisputeError] = useState<string | null>(null);
  const [disputeSuccess, setDisputeSuccess] = useState<string | null>(null);

  // Fetch viewer-aware match result status
  const {
    data: resultStatus,
    isLoading,
    isRefetching,
    refetch: refetchResultStatus,
  } = useQuery<MatchResultViewerState>({
    queryKey: ["match-result-status", match.id],
    queryFn: () => api.getMatchResultStatus(match.id),
    enabled: !!match.id,
    refetchInterval: (query) => {
      // Poll every 10s if majority window is open or still waiting for consensus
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

  // Query team rating history when match is verified
  const isVerified = resultStatus?.result != null || match.status === "VERIFIED";

  const { data: homeHistoryData, isLoading: isLoadingHomeHistory } = useQuery({
    queryKey: ["team-rating-history", match.homeTeamId],
    queryFn: () => api.getTeamRatingHistory(match.homeTeamId, { page: 1, pageSize: 50 }),
    enabled: isVerified,
  });

  const { data: awayHistoryData, isLoading: isLoadingAwayHistory } = useQuery({
    queryKey: ["team-rating-history", match.awayTeamId],
    queryFn: () => api.getTeamRatingHistory(match.awayTeamId, { page: 1, pageSize: 50 }),
    enabled: isVerified,
  });

  const homeRatingHistory = homeHistoryData?.items?.find((h) => h.matchId === match.id);
  const awayRatingHistory = awayHistoryData?.items?.find((h) => h.matchId === match.id);

  // Determine viewer role
  const viewerRole: MatchResultSubmitterRole | null =
    resultStatus?.viewerRole ??
    (user?.id === match.homeCaptainId
      ? "HOME_CAPTAIN"
      : user?.id === match.awayCaptainId
        ? "AWAY_CAPTAIN"
        : user?.id === match.pitchOwnerId
          ? "PITCH_OWNER"
          : null);

  const canSubmit =
    viewerRole !== null &&
    resultStatus !== undefined &&
    !resultStatus.hasViewerSubmitted &&
    match.status !== "CANCELLED";

  const handleScoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (homeScore < 0 || homeScore > 99 || awayScore < 0 || awayScore > 99) {
      setScoreError("Scores must be integers between 0 and 99.");
      return;
    }

    setIsSubmittingScore(true);
    setScoreError(null);
    setScoreSuccess(null);

    try {
      await api.submitMatchResult(
        match.id,
        { homeScore, awayScore },
        submissionIdempotencyKey,
      );

      setScoreSuccess("Match score submitted successfully!");
      // Reset idempotency key for any future operation
      setSubmissionIdempotencyKey(generateIdempotencyKey());

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["match-result-status", match.id] }),
        queryClient.invalidateQueries({ queryKey: ["match", match.id] }),
        queryClient.invalidateQueries({ queryKey: ["owner-matches"] }),
        queryClient.invalidateQueries({ queryKey: ["viewer-action-queue"] }),
      ]);
      onUpdated?.();
    } catch (err: unknown) {
      // Retain scores and idempotency key on error for safe retry
      setScoreError(
        err instanceof Error
          ? err.message
          : "Failed to submit match score. You may retry safely.",
      );
    } finally {
      setIsSubmittingScore(false);
    }
  };

  const handleDisputeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeReason.trim()) {
      setDisputeError("A dispute reason is required (1 to 500 characters).");
      return;
    }

    setIsSubmittingDispute(true);
    setDisputeError(null);
    setDisputeSuccess(null);

    try {
      await api.disputeMatchResult(match.id, {
        reason: disputeReason.trim(),
      });

      setDisputeSuccess("Dispute lodged successfully. Fixture escalated to Admin Review.");
      setDisputeReason("");

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["match-result-status", match.id] }),
        queryClient.invalidateQueries({ queryKey: ["match", match.id] }),
      ]);
      onUpdated?.();
    } catch (err: unknown) {
      // Retain reason on error
      setDisputeError(
        err instanceof Error
          ? err.message
          : "Failed to lodge dispute. Please verify input.",
      );
    } finally {
      setIsSubmittingDispute(false);
    }
  };

  // Badge renderer for consensus labels
  const renderConsensusBadge = (
    verificationMethod?: ResultVerificationMethod | null,
    isDisputed?: boolean,
    isMajorityPending?: boolean,
  ) => {
    if (isDisputed) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-[#ff5449]/20 text-[#ff5449] border border-[#ff5449]/40">
          <span className="w-2 h-2 rounded-full bg-[#ff5449] animate-pulse" />
          DISPUTED
        </span>
      );
    }

    if (isMajorityPending) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-[#ffb200]/20 text-[#ffb200] border border-[#ffb200]/40">
          <span className="w-2 h-2 rounded-full bg-[#ffb200] animate-pulse" />
          MAJORITY_PENDING
        </span>
      );
    }

    switch (verificationMethod) {
      case "UNANIMOUS":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-[#00fd93]/20 text-[#00fd93] border border-[#00fd93]/40">
            <span className="w-2 h-2 rounded-full bg-[#00fd93]" />
            UNANIMOUS
          </span>
        );
      case "CAPTAINS_AGREED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-[#c3f400]/20 text-[#c3f400] border border-[#c3f400]/40">
            <span className="w-2 h-2 rounded-full bg-[#c3f400]" />
            CAPTAINS_AGREED
          </span>
        );
      case "MAJORITY":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-[#c3f400]/20 text-[#c3f400] border border-[#c3f400]/40">
            <span className="w-2 h-2 rounded-full bg-[#c3f400]" />
            MAJORITY
          </span>
        );
      case "ADMIN_RESOLVED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-sky-500/20 text-sky-400 border border-sky-500/40">
            <span className="w-2 h-2 rounded-full bg-sky-400" />
            ADMIN_RESOLVED
          </span>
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
        return `Pitch Facility Owner (${match.pitch.name})`;
      default:
        return role;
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

  return (
    <div className="bg-[#111412] border border-white/10 rounded-2xl p-6 md:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-xs font-bold text-[#c3f400] uppercase tracking-wider">
              Three-Party Result Consensus
            </span>
            <span className="text-white/20">•</span>
            <span className="font-mono text-[11px] text-[#8e9379]">
              Captains & Facility Owner Verification
            </span>
          </div>
          <h3 className="font-headline text-xl font-bold text-white tracking-wide">
            MATCH RESULT & SCORE VERIFICATION
          </h3>
        </div>

        {/* Consensus Badge */}
        <div className="flex items-center gap-2">
          {renderConsensusBadge(
            resultStatus?.result?.verificationMethod,
            resultStatus?.status === "DISPUTED" || resultStatus?.dispute?.status === "OPEN",
            isMajorityWindowOpen,
          )}
        </div>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="py-8 flex items-center justify-center gap-3 text-sm font-mono text-[#8e9379]">
          <div className="w-5 h-5 border-2 border-[#c3f400] border-t-transparent rounded-full animate-spin" />
          Synchronizing score submissions & consensus state…
        </div>
      )}

      {/* 1. BEFORE SUBMISSION: Authorized role can submit score, no scores shown */}
      {!isLoading && canSubmit && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl bg-[#1d201e] border border-white/10">
            <div className="flex items-start gap-3">
              <span className="text-2xl">📝</span>
              <div className="space-y-1">
                <h4 className="font-headline text-base font-bold text-white">
                  SUBMIT OFFICIAL MATCH SCORE
                </h4>
                <p className="text-xs text-[#c4c9ac] leading-relaxed">
                  As the <strong className="text-[#c3f400]">{viewerRole ? getRoleDisplayName(viewerRole) : "authorized participant"}</strong>, please enter the final match score below.
                  Scores from other parties remain hidden until you submit your score.
                </p>
                <div className="font-mono text-xs text-[#8e9379] pt-1">
                  Submissions recorded: <strong>{resultStatus?.submittedRoleCount ?? 0} / 3</strong> parties
                </div>
              </div>
            </div>
          </div>

          {scoreError && (
            <div className="p-4 rounded-xl bg-[#ff5449]/15 border border-[#ff5449]/30 text-[#ffb4ab] text-xs font-mono">
              ⚠️ {scoreError}
            </div>
          )}

          {scoreSuccess && (
            <div className="p-4 rounded-xl bg-[#00fd93]/15 border border-[#00fd93]/30 text-[#00fd93] text-xs font-mono">
              ✓ {scoreSuccess}
            </div>
          )}

          <form onSubmit={handleScoreSubmit} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Home Team Score */}
              <div className="p-5 rounded-xl bg-black/40 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-headline text-sm font-bold text-white uppercase truncate">
                    {match.homeTeam.name}
                  </span>
                  <span className="font-mono text-xs text-[#8e9379]">HOME</span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setHomeScore((prev) => Math.max(0, prev - 1))}
                    disabled={isSubmittingScore || homeScore <= 0}
                    className="w-12 h-12 rounded-xl bg-[#272b29] hover:bg-[#343a37] text-white text-xl font-bold font-mono transition-colors disabled:opacity-40"
                    aria-label="Decrease home score"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={homeScore}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setHomeScore(isNaN(val) ? 0 : Math.max(0, Math.min(99, val)));
                    }}
                    disabled={isSubmittingScore}
                    className="flex-1 text-center font-headline text-3xl font-black bg-[#151916] text-[#c3f400] border border-white/15 rounded-xl py-2 focus:outline-none focus:border-[#c3f400]"
                  />
                  <button
                    type="button"
                    onClick={() => setHomeScore((prev) => Math.min(99, prev + 1))}
                    disabled={isSubmittingScore || homeScore >= 99}
                    className="w-12 h-12 rounded-xl bg-[#272b29] hover:bg-[#343a37] text-white text-xl font-bold font-mono transition-colors disabled:opacity-40"
                    aria-label="Increase home score"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Away Team Score */}
              <div className="p-5 rounded-xl bg-black/40 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-headline text-sm font-bold text-white uppercase truncate">
                    {match.awayTeam.name}
                  </span>
                  <span className="font-mono text-xs text-[#8e9379]">AWAY</span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setAwayScore((prev) => Math.max(0, prev - 1))}
                    disabled={isSubmittingScore || awayScore <= 0}
                    className="w-12 h-12 rounded-xl bg-[#272b29] hover:bg-[#343a37] text-white text-xl font-bold font-mono transition-colors disabled:opacity-40"
                    aria-label="Decrease away score"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={awayScore}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setAwayScore(isNaN(val) ? 0 : Math.max(0, Math.min(99, val)));
                    }}
                    disabled={isSubmittingScore}
                    className="flex-1 text-center font-headline text-3xl font-black bg-[#151916] text-[#c3f400] border border-white/15 rounded-xl py-2 focus:outline-none focus:border-[#c3f400]"
                  />
                  <button
                    type="button"
                    onClick={() => setAwayScore((prev) => Math.min(99, prev + 1))}
                    disabled={isSubmittingScore || awayScore >= 99}
                    className="w-12 h-12 rounded-xl bg-[#272b29] hover:bg-[#343a37] text-white text-xl font-bold font-mono transition-colors disabled:opacity-40"
                    aria-label="Increase away score"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-4">
              <span className="font-mono text-xs text-[#8e9379]">
                Key: {submissionIdempotencyKey.slice(0, 8)}…
              </span>
              <button
                type="submit"
                disabled={isSubmittingScore}
                className="px-6 py-3 rounded-xl bg-[#c3f400] text-black font-headline text-sm font-bold uppercase tracking-wider hover:bg-[#abd600] active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none flex items-center gap-2 shadow-lg shadow-[#c3f400]/10"
              >
                {isSubmittingScore ? (
                  <>
                    <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                    <span>SUBMITTING SCORE…</span>
                  </>
                ) : (
                  <span>CONFIRM & SUBMIT SCORE</span>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 2. AFTER SUBMISSION (and consensus NOT closed): Show ONLY actor's score */}
      {!isLoading && resultStatus?.hasViewerSubmitted && !isConsensusClosed && (
        <div className="space-y-4">
          <div className="p-6 rounded-xl bg-black/40 border border-[#00fd93]/30 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold text-[#00fd93] uppercase tracking-wider flex items-center gap-1.5">
                <span>✓</span> YOUR SUBMITTED SCORE
              </span>
              <span className="font-mono text-xs text-[#8e9379]">
                Role: {viewerRole ? getRoleDisplayName(viewerRole) : "You"}
              </span>
            </div>

            <div className="flex items-center justify-center gap-6 py-2">
              <div className="text-right">
                <div className="font-headline text-lg font-bold text-white">{match.homeTeam.name}</div>
                <div className="font-mono text-xs text-[#8e9379]">Home</div>
              </div>
              <div className="font-headline text-4xl font-black text-[#c3f400] px-4 py-1 rounded-xl bg-[#151916] border border-white/10">
                {resultStatus.mySubmission?.homeScore} - {resultStatus.mySubmission?.awayScore}
              </div>
              <div className="text-left">
                <div className="font-headline text-lg font-bold text-white">{match.awayTeam.name}</div>
                <div className="font-mono text-xs text-[#8e9379]">Away</div>
              </div>
            </div>

            <p className="font-mono text-xs text-[#8e9379] text-center pt-2 border-t border-white/5">
              🔒 Other scores remain hidden to ensure unprompted consensus.
              Submissions: <strong>{resultStatus.submittedRoleCount} / 3</strong> completed.
            </p>
          </div>
        </div>
      )}

      {/* 3. MAJORITY_PENDING WINDOW: 2-of-3 agreement with 24-hour review */}
      {!isLoading && isMajorityWindowOpen && resultStatus?.consensusWindow && (
        <div className="p-6 rounded-xl bg-[#ffb200]/10 border border-[#ffb200]/30 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#ffb200] animate-pulse" />
                <span className="font-headline text-sm font-bold text-[#ffb200] uppercase">
                  MAJORITY SCORE PROPOSED (24-HOUR CONSENSUS WINDOW)
                </span>
              </div>
              <p className="text-xs text-[#c4c9ac] leading-relaxed">
                Two parties agree on the final score. A 24-hour review period is active.
                If no dispute is lodged before the window closes, the proposed score verifies automatically.
              </p>
            </div>
            <div className="text-right font-mono text-xs">
              <span className="text-[#8e9379] block">CLOSES AT</span>
              <span className="text-white font-bold">
                {formatAlgiersDateTime(resultStatus.consensusWindow.closesAt)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-6 py-2">
            <span className="font-headline text-base font-bold text-white">{match.homeTeam.name}</span>
            <span className="font-headline text-3xl font-black text-[#ffb200] px-4 py-1 rounded-lg bg-black/40 border border-[#ffb200]/30">
              {resultStatus.consensusWindow.proposedHomeScore} - {resultStatus.consensusWindow.proposedAwayScore}
            </span>
            <span className="font-headline text-base font-bold text-white">{match.awayTeam.name}</span>
          </div>

          {/* Dissenting Role Dispute Action */}
          {isDissentingViewer && (
            <div className="pt-4 border-t border-[#ffb200]/20 space-y-3">
              <div className="flex items-center gap-2 text-xs font-headline font-bold text-[#ffb4ab]">
                <span>⚖️</span>
                <span>YOU ARE DESIGNATED AS THE DISSENTING ROLE. DISPUTE THIS PROPOSED SCORE:</span>
              </div>

              {disputeError && (
                <div className="p-3 rounded-lg bg-[#ff5449]/15 border border-[#ff5449]/30 text-[#ffb4ab] text-xs font-mono">
                  ⚠️ {disputeError}
                </div>
              )}

              {disputeSuccess && (
                <div className="p-3 rounded-lg bg-[#00fd93]/15 border border-[#00fd93]/30 text-[#00fd93] text-xs font-mono">
                  ✓ {disputeSuccess}
                </div>
              )}

              <form onSubmit={handleDisputeSubmit} className="space-y-3">
                <textarea
                  rows={3}
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  placeholder="Explain why the proposed score is incorrect (1 to 500 characters)…"
                  disabled={isSubmittingDispute}
                  maxLength={500}
                  className="w-full bg-[#151916] text-white border border-white/15 rounded-xl p-3 text-xs focus:outline-none focus:border-[#ff5449] placeholder:text-[#8e9379]"
                />
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-[#8e9379]">
                    {disputeReason.length} / 500 characters
                  </span>
                  <button
                    type="submit"
                    disabled={isSubmittingDispute || !disputeReason.trim()}
                    className="px-5 py-2.5 rounded-xl bg-[#ff5449] text-white font-headline text-xs font-bold uppercase tracking-wider hover:bg-[#e04338] transition-all disabled:opacity-50 flex items-center gap-2"
                  >
                    {isSubmittingDispute ? "Lodging Dispute…" : "Dispute Proposed Result"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* 4. DISPUTED STATE: Match is disputed, awaiting admin review */}
      {!isLoading &&
        (resultStatus?.status === "DISPUTED" || resultStatus?.dispute?.status === "OPEN") &&
        !resultStatus?.result && (
          <div className="p-6 rounded-xl bg-[#ff5449]/10 border border-[#ff5449]/30 space-y-3">
            <div className="flex items-center gap-2 text-[#ffb4ab]">
              <span className="text-xl">⚠️</span>
              <span className="font-headline text-sm font-bold uppercase">
                DISPUTED MATCH RESULT — ESCALATED TO ADMINISTRATOR QUEUE
              </span>
            </div>
            <p className="text-xs text-[#c4c9ac] leading-relaxed">
              Consensus could not be reached or a dispute was officially registered by the dissenting participant.
              An administrator will review match submissions, facility records, and player accounts to adjudicate the verified score.
            </p>
            {resultStatus?.dispute?.reason && (
              <div className="p-3 rounded-lg bg-black/40 border border-[#ff5449]/20 font-mono text-xs text-[#ffb4ab]">
                <strong className="text-white block mb-0.5">Dispute Reason:</strong>
                "{resultStatus.dispute.reason}"
              </div>
            )}
          </div>
        )}

      {/* 5. VERIFIED CONSENSUS CLOSED: Show verified score and breakdown of all submissions */}
      {!isLoading && resultStatus?.result && (
        <div className="space-y-6">
          <div className="p-6 rounded-xl bg-black/40 border border-[#00fd93]/30 text-center space-y-2">
            <span className="font-mono text-xs font-bold text-[#00fd93] uppercase tracking-wider">
              OFFICIAL VERIFIED RESULT ({resultStatus.result.verificationMethod})
            </span>
            <div className="flex items-center justify-center gap-6 py-2">
              <span className="font-headline text-2xl font-bold text-white">
                {match.homeTeam.name}
              </span>
              <span className="font-headline text-5xl font-black text-[#00fd93] px-6 py-2 rounded-2xl bg-[#151916] border border-[#00fd93]/40 shadow-lg shadow-[#00fd93]/10">
                {resultStatus.result.homeScore} - {resultStatus.result.awayScore}
              </span>
              <span className="font-headline text-2xl font-bold text-white">
                {match.awayTeam.name}
              </span>
            </div>
            <p className="font-mono text-xs text-[#8e9379]">
              Verified on {formatAlgiersDateTime(resultStatus.result.verifiedAt)}
            </p>
          </div>

          {/* Official Rating Changes (Read-Only) */}
          <div className="p-6 rounded-xl bg-black/30 border border-white/10 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <span className="font-headline text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <span className="text-[#00fd93]">⚡</span> RATING MOVEMENT & ELO UPDATES (READ-ONLY)
                </span>
              </div>
              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-mono font-bold bg-[#00fd93]/15 text-[#00fd93] border border-[#00fd93]/30">
                {resultStatus.result.verificationMethod}
              </span>
            </div>

            {isLoadingHomeHistory || isLoadingAwayHistory ? (
              <div className="py-4 text-center text-xs font-mono text-[#8e9379]">
                Synchronizing team rating history…
              </div>
            ) : homeRatingHistory && awayRatingHistory ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Home Team Movement */}
                <div className="p-4 rounded-xl bg-[#151916] border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-headline text-xs font-bold text-[#c3f400] uppercase truncate">
                      {match.homeTeam.name}
                    </span>
                    <span className="font-mono text-[11px] text-[#8e9379]">Home Squad</span>
                  </div>

                  <div className="flex items-center gap-2 font-mono text-base font-bold text-white">
                    <span>{homeRatingHistory.ratingBefore}</span>
                    <span className="text-[#8e9379]">→</span>
                    <span
                      className={
                        homeRatingHistory.ratingChange > 0
                          ? "text-[#00fd93]"
                          : homeRatingHistory.ratingChange < 0
                            ? "text-[#ff5449]"
                            : "text-[#ffb200]"
                      }
                    >
                      {homeRatingHistory.ratingChange > 0
                        ? `+${homeRatingHistory.ratingChange}`
                        : homeRatingHistory.ratingChange}
                    </span>
                    <span className="text-[#8e9379]">→</span>
                    <span className="text-white">{homeRatingHistory.ratingAfter}</span>
                  </div>

                  <div className="text-[11px] font-mono text-[#8e9379]">
                    Result:{" "}
                    {resultStatus.result.homeScore > resultStatus.result.awayScore
                      ? "Win"
                      : resultStatus.result.homeScore < resultStatus.result.awayScore
                        ? "Loss"
                        : "Draw"}
                    {" · "}Expected: {Number(homeRatingHistory.expectedScore).toFixed(2)}
                  </div>
                </div>

                {/* Away Team Movement */}
                <div className="p-4 rounded-xl bg-[#151916] border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-headline text-xs font-bold text-[#00fd93] uppercase truncate">
                      {match.awayTeam.name}
                    </span>
                    <span className="font-mono text-[11px] text-[#8e9379]">Away Squad</span>
                  </div>

                  <div className="flex items-center gap-2 font-mono text-base font-bold text-white">
                    <span>{awayRatingHistory.ratingBefore}</span>
                    <span className="text-[#8e9379]">→</span>
                    <span
                      className={
                        awayRatingHistory.ratingChange > 0
                          ? "text-[#00fd93]"
                          : awayRatingHistory.ratingChange < 0
                            ? "text-[#ff5449]"
                            : "text-[#ffb200]"
                      }
                    >
                      {awayRatingHistory.ratingChange > 0
                        ? `+${awayRatingHistory.ratingChange}`
                        : awayRatingHistory.ratingChange}
                    </span>
                    <span className="text-[#8e9379]">→</span>
                    <span className="text-white">{awayRatingHistory.ratingAfter}</span>
                  </div>

                  <div className="text-[11px] font-mono text-[#8e9379]">
                    Result:{" "}
                    {resultStatus.result.awayScore > resultStatus.result.homeScore
                      ? "Win"
                      : resultStatus.result.awayScore < resultStatus.result.homeScore
                        ? "Loss"
                        : "Draw"}
                    {" · "}Expected: {Number(awayRatingHistory.expectedScore).toFixed(2)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-2 text-center text-xs font-mono text-[#8e9379]">
                Rating calculation recorded atomically upon verification.
              </div>
            )}
          </div>

          {/* All Submissions Breakdown */}
          {resultStatus.allSubmissions && resultStatus.allSubmissions.length > 0 && (
            <div className="space-y-3">
              <h4 className="font-headline text-xs font-bold text-[#c4c9ac] uppercase tracking-wider">
                Three-Party Submission Records
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {resultStatus.allSubmissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="p-4 rounded-xl bg-[#151916] border border-white/10 space-y-1"
                  >
                    <div className="font-headline text-xs font-bold text-[#c3f400] truncate">
                      {getRoleDisplayName(sub.role)}
                    </div>
                    <div className="font-headline text-xl font-bold text-white">
                      {sub.homeScore} - {sub.awayScore}
                    </div>
                    <div className="font-mono text-[10px] text-[#8e9379]">
                      {formatAlgiersDateTime(sub.submittedAt)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
