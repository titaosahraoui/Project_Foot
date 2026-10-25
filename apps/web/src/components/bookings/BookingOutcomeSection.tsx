"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  BookingDetailDto,
  BookingTeamOutcomeType,
  TeamReliabilitySummary,
} from "@footconnect/shared";
import { api } from "@/lib/api";
import { formatAlgiersDateTime } from "@/lib/format-time";

interface BookingOutcomeSectionProps {
  booking: BookingDetailDto;
  onUpdated?: () => void;
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `key_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function BookingOutcomeSection({ booking, onUpdated }: BookingOutcomeSectionProps) {
  const queryClient = useQueryClient();
  const [currentTime] = useState(() => Date.now());

  // Form states - preserved across errors
  const [challengerOutcome, setChallengerOutcome] = useState<BookingTeamOutcomeType>("COMPLETED");
  const [opponentOutcome, setOpponentOutcome] = useState<BookingTeamOutcomeType>("COMPLETED");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  // Fetch team reliability summaries for both teams
  const { data: challengerReliability } = useQuery<TeamReliabilitySummary>({
    queryKey: ["team-reliability", booking.challengerTeamId],
    queryFn: () => api.getTeamReliability(booking.challengerTeamId),
    enabled: !!booking.challengerTeamId,
  });

  const { data: opponentReliability } = useQuery<TeamReliabilitySummary>({
    queryKey: ["team-reliability", booking.opponentTeamId],
    queryFn: () => api.getTeamReliability(booking.opponentTeamId),
    enabled: !!booking.opponentTeamId,
  });

  const outcomeReport = booking.outcomeReport;
  const canReport = booking.viewerPermissions?.canReportOutcome ?? (!outcomeReport && booking.status === "CONFIRMED");

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    try {
      const outcomes = [
        { teamId: booking.challengerTeamId, type: challengerOutcome },
        { teamId: booking.opponentTeamId, type: opponentOutcome },
      ];

      await api.reportBookingOutcome(
        booking.id,
        {
          notes: notes.trim() || undefined,
          outcomes,
        },
        generateIdempotencyKey(),
      );

      setSubmitSuccess("Outcome report submitted successfully! Teams have 24 hours to review.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["booking-detail", booking.id] }),
        queryClient.invalidateQueries({ queryKey: ["team-reliability", booking.challengerTeamId] }),
        queryClient.invalidateQueries({ queryKey: ["team-reliability", booking.opponentTeamId] }),
        queryClient.invalidateQueries({ queryKey: ["owner-bookings"] }),
        queryClient.invalidateQueries({ queryKey: ["viewer-action-queue"] }),
      ]);
      onUpdated?.();
    } catch (err: unknown) {
      // PRESERVE REASON INPUT ON ERROR: notes and outcome selections stay in state
      setSubmitError(
        err instanceof Error ? err.message : "Failed to submit outcome report. Please check input and try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pt-4 border-t border-white/10">
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <div>
          <span className="font-mono text-xs text-[#8e9379] uppercase tracking-wider block">
            Reputation & Match Verification
          </span>
          <h4 className="font-headline text-lg font-bold text-white">
            Booking Outcome & Reliability
          </h4>
        </div>
        {outcomeReport ? (
          <span className="px-2.5 py-1 rounded bg-[#00fd93]/10 border border-[#00fd93]/30 text-[#00fd93] font-mono text-xs font-semibold uppercase">
            Reported
          </span>
        ) : canReport ? (
          <span className="px-2.5 py-1 rounded bg-[#c3f400]/10 border border-[#c3f400]/30 text-[#c3f400] font-mono text-xs font-semibold uppercase">
            Report Due
          </span>
        ) : (
          <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10 text-[#c4c9ac] font-mono text-xs">
            Not Available Yet
          </span>
        )}
      </div>

      {/* Explicit Effect on Reliability System Banner */}
      <div className="bg-[#151916] border border-white/10 rounded-xl p-4 text-xs space-y-2">
        <span className="font-mono text-[11px] font-semibold text-[#c3f400] uppercase tracking-wider block">
          ⚡ System Rules: Explicit Effect on Reliability
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono text-[11px]">
          <div className="p-2 rounded bg-black/40 border border-white/5">
            <span className="text-[#00fd93] font-bold block">COMPLETED</span>
            <span className="text-[#c4c9ac]">+4 quarter-points (100%)</span>
          </div>
          <div className="p-2 rounded bg-black/40 border border-white/5">
            <span className="text-[#ffb200] font-bold block">LATE CANCEL</span>
            <span className="text-[#c4c9ac]">+1 quarter-point (25%)</span>
          </div>
          <div className="p-2 rounded bg-black/40 border border-white/5">
            <span className="text-[#ff5449] font-bold block">NO SHOW</span>
            <span className="text-[#c4c9ac]">0 quarter-points (0%)</span>
          </div>
          <div className="p-2 rounded bg-black/40 border border-white/5">
            <span className="text-[#8e9379] font-bold block">OWNER CANCEL</span>
            <span className="text-[#c4c9ac]">Excluded (Neutral)</span>
          </div>
        </div>
        <p className="text-[11px] text-[#8e9379] pt-1">
          Formula: Reliability Score = round(100 × earnedQuarterPoints / (resolvedCount × 4)). Teams with fewer than 3 matches are labeled &quot;NEW&quot;. Teams with ≥ 80% are &quot;RELIABLE&quot;; below 80% are &quot;AT_RISK&quot;.
        </p>
      </div>

      {/* Current Team Reliability Counts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Challenger Team Reliability */}
        <div className="p-4 rounded-xl bg-[#111412] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-headline font-semibold text-white text-sm">
              {booking.challengerTeam?.name ?? "Challenger Team"}
            </span>
            <span
              className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${
                challengerReliability?.label === "RELIABLE"
                  ? "bg-[#00fd93]/10 border-[#00fd93]/30 text-[#00fd93]"
                  : challengerReliability?.label === "AT_RISK"
                    ? "bg-[#ff5449]/10 border-[#ff5449]/30 text-[#ff5449]"
                    : "bg-[#c3f400]/10 border-[#c3f400]/30 text-[#c3f400]"
              }`}
            >
              {challengerReliability?.label ?? "NEW"}{" "}
              {challengerReliability?.percentage != null ? `(${challengerReliability.percentage}%)` : ""}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1 text-center font-mono text-[11px] text-[#c4c9ac] pt-1">
            <div className="bg-white/5 p-1 rounded">
              <span className="text-[#8e9379] block text-[9px]">DONE</span>
              <span className="text-white font-bold">{challengerReliability?.completed ?? 0}</span>
            </div>
            <div className="bg-white/5 p-1 rounded">
              <span className="text-[#8e9379] block text-[9px]">LATE</span>
              <span className="text-[#ffb200] font-bold">{challengerReliability?.lateCancellations ?? 0}</span>
            </div>
            <div className="bg-white/5 p-1 rounded">
              <span className="text-[#8e9379] block text-[9px]">NO-SHOW</span>
              <span className="text-[#ff5449] font-bold">{challengerReliability?.noShows ?? 0}</span>
            </div>
            <div className="bg-white/5 p-1 rounded">
              <span className="text-[#8e9379] block text-[9px]">TOTAL</span>
              <span className="text-white font-bold">{challengerReliability?.resolvedCount ?? 0}</span>
            </div>
            <div className="bg-white/5 p-1 rounded">
              <span className="text-[#8e9379] block text-[9px]">QPTS</span>
              <span className="text-[#c3f400] font-bold">{challengerReliability?.earnedQuarterPoints ?? 0}</span>
            </div>
          </div>
        </div>

        {/* Opponent Team Reliability */}
        <div className="p-4 rounded-xl bg-[#111412] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-headline font-semibold text-white text-sm">
              {booking.opponentTeam?.name ?? "Opponent Team"}
            </span>
            <span
              className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${
                opponentReliability?.label === "RELIABLE"
                  ? "bg-[#00fd93]/10 border-[#00fd93]/30 text-[#00fd93]"
                  : opponentReliability?.label === "AT_RISK"
                    ? "bg-[#ff5449]/10 border-[#ff5449]/30 text-[#ff5449]"
                    : "bg-[#c3f400]/10 border-[#c3f400]/30 text-[#c3f400]"
              }`}
            >
              {opponentReliability?.label ?? "NEW"}{" "}
              {opponentReliability?.percentage != null ? `(${opponentReliability.percentage}%)` : ""}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1 text-center font-mono text-[11px] text-[#c4c9ac] pt-1">
            <div className="bg-white/5 p-1 rounded">
              <span className="text-[#8e9379] block text-[9px]">DONE</span>
              <span className="text-white font-bold">{opponentReliability?.completed ?? 0}</span>
            </div>
            <div className="bg-white/5 p-1 rounded">
              <span className="text-[#8e9379] block text-[9px]">LATE</span>
              <span className="text-[#ffb200] font-bold">{opponentReliability?.lateCancellations ?? 0}</span>
            </div>
            <div className="bg-white/5 p-1 rounded">
              <span className="text-[#8e9379] block text-[9px]">NO-SHOW</span>
              <span className="text-[#ff5449] font-bold">{opponentReliability?.noShows ?? 0}</span>
            </div>
            <div className="bg-white/5 p-1 rounded">
              <span className="text-[#8e9379] block text-[9px]">TOTAL</span>
              <span className="text-white font-bold">{opponentReliability?.resolvedCount ?? 0}</span>
            </div>
            <div className="bg-white/5 p-1 rounded">
              <span className="text-[#8e9379] block text-[9px]">QPTS</span>
              <span className="text-[#c3f400] font-bold">{opponentReliability?.earnedQuarterPoints ?? 0}</span>
            </div>
          </div>
        </div>
      </div>

      {/* If Outcome Report already exists: Show Original Report, Current State, Deadlines, and Dispute Status */}
      {outcomeReport ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-[#151916] border border-white/10 space-y-3">
            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <span className="font-mono text-xs text-[#8e9379] uppercase">Original Report</span>
              <span className="font-mono text-xs text-[#c4c9ac]">
                Reported {formatAlgiersDateTime(outcomeReport.reportedAt)}
              </span>
            </div>

            {outcomeReport.notes && (
              <div className="text-xs bg-black/30 p-2.5 rounded border border-white/5">
                <span className="text-[#8e9379] font-mono uppercase block text-[10px] mb-0.5">Owner Notes:</span>
                <p className="text-white italic">&quot;{outcomeReport.notes}&quot;</p>
              </div>
            )}

            {/* Team Outcomes List */}
            <div className="space-y-3 pt-1">
              {outcomeReport.teamOutcomes?.map((teamOutcome) => {
                const isChallenger = teamOutcome.teamId === booking.challengerTeamId;
                const teamName = isChallenger
                  ? (booking.challengerTeam?.name ?? "Challenger Team")
                  : (booking.opponentTeam?.name ?? "Opponent Team");

                const deadline = new Date(teamOutcome.responseDeadline);
                const isExpired = deadline.getTime() <= currentTime;

                return (
                  <div
                    key={teamOutcome.id}
                    className="p-3.5 rounded-lg bg-black/40 border border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-headline font-bold text-white text-sm block">
                          {teamName}
                        </span>
                        <span className="text-xs font-mono text-[#c3f400]">
                          Reported Outcome: {teamOutcome.type}
                        </span>
                      </div>
                      <div className="text-right">
                        <span
                          className={`font-mono text-xs px-2 py-0.5 rounded font-bold uppercase ${
                            teamOutcome.state === "ACCEPTED"
                              ? "bg-[#00fd93]/10 text-[#00fd93] border border-[#00fd93]/30"
                              : teamOutcome.state === "DISPUTED"
                                ? "bg-[#ff5449]/10 text-[#ff5449] border border-[#ff5449]/30"
                                : teamOutcome.state === "RESOLVED"
                                  ? "bg-[#c3f400]/10 text-[#c3f400] border border-[#c3f400]/30"
                                  : "bg-[#ffb200]/10 text-[#ffb200] border border-[#ffb200]/30"
                          }`}
                        >
                          {teamOutcome.state.replace("_", " ")}
                        </span>
                      </div>
                    </div>

                    {/* Deadline */}
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#8e9379] pt-1 border-t border-white/5">
                      <span>Response Deadline:</span>
                      <span className={isExpired ? "text-[#ff5449]" : "text-[#c4c9ac]"}>
                        {formatAlgiersDateTime(teamOutcome.responseDeadline)}{" "}
                        {isExpired ? "(Passed)" : "(Pending)"}
                      </span>
                    </div>

                    {/* Dispute Details (if disputed or resolved) */}
                    {teamOutcome.dispute && (
                      <div className="p-2.5 rounded bg-[#ff5449]/10 border border-[#ff5449]/30 space-y-1.5 mt-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-[#ffb4ab] font-bold uppercase">
                            Captain Dispute: {teamOutcome.dispute.status}
                          </span>
                          <span className="font-mono text-[10px] text-[#c4c9ac]">
                            {formatAlgiersDateTime(teamOutcome.dispute.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-white bg-black/40 p-2 rounded border border-white/5">
                          &quot;{teamOutcome.dispute.reason}&quot;
                        </p>

                        {/* Admin Resolution if resolved */}
                        {teamOutcome.dispute.status === "RESOLVED" && teamOutcome.dispute.resolvedAt && (
                          <div className="text-[11px] bg-black/50 p-2 rounded border border-[#00fd93]/30 space-y-1">
                            <span className="font-mono text-[#00fd93] font-bold block">
                              ADMIN RESOLUTION NOTE
                            </span>
                            <p className="text-[#c4c9ac]">Notes: {teamOutcome.dispute.resolutionNotes ?? "Resolved"}</p>
                            <span className="font-mono text-[10px] text-[#8e9379] block">
                              Resolved at: {formatAlgiersDateTime(teamOutcome.dispute.resolvedAt)}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : canReport ? (
        /* Owner Outcome Reporting Form */
        <form onSubmit={handleReportSubmit} className="space-y-4 p-4 rounded-xl bg-[#151916] border border-white/10">
          <div className="border-b border-white/5 pb-2">
            <span className="font-headline font-bold text-white text-sm block">
              Submit Match Outcome Report
            </span>
            <p className="text-xs text-[#8e9379] mt-0.5">
              Report the factual attendance and completion of this fixture. Both team captains will receive 24 hours to review and accept or dispute.
            </p>
          </div>

          {submitError && (
            <div className="p-3 rounded-lg bg-[#ff5449]/10 border border-[#ff5449]/40 text-[#ffb4ab] text-xs">
              <span className="font-bold block mb-0.5">Submission Error</span>
              {submitError}
            </div>
          )}

          {submitSuccess && (
            <div className="p-3 rounded-lg bg-[#00fd93]/10 border border-[#00fd93]/40 text-[#00fd93] text-xs">
              {submitSuccess}
            </div>
          )}

          {/* Challenger Outcome Selector */}
          <div className="space-y-1.5">
            <label className="block text-xs font-mono text-[#c4c9ac] uppercase">
              {booking.challengerTeam?.name ?? "Challenger Team"} Outcome:
            </label>
            <select
              value={challengerOutcome}
              onChange={(e) => setChallengerOutcome(e.target.value as BookingTeamOutcomeType)}
              className="w-full bg-[#111412] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#c3f400]"
            >
              <option value="COMPLETED">COMPLETED (Played match, reliable)</option>
              <option value="NO_SHOW">NO_SHOW (Did not attend without notice)</option>
              <option value="LATE_CANCELLATION">LATE_CANCELLATION (Cancelled within 2 hours)</option>
              <option value="EXCLUDED_OWNER_CANCELLATION">EXCLUDED_OWNER_CANCELLATION (Pitch owner cancelled)</option>
            </select>
          </div>

          {/* Opponent Outcome Selector */}
          <div className="space-y-1.5">
            <label className="block text-xs font-mono text-[#c4c9ac] uppercase">
              {booking.opponentTeam?.name ?? "Opponent Team"} Outcome:
            </label>
            <select
              value={opponentOutcome}
              onChange={(e) => setOpponentOutcome(e.target.value as BookingTeamOutcomeType)}
              className="w-full bg-[#111412] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#c3f400]"
            >
              <option value="COMPLETED">COMPLETED (Played match, reliable)</option>
              <option value="NO_SHOW">NO_SHOW (Did not attend without notice)</option>
              <option value="LATE_CANCELLATION">LATE_CANCELLATION (Cancelled within 2 hours)</option>
              <option value="EXCLUDED_OWNER_CANCELLATION">EXCLUDED_OWNER_CANCELLATION (Pitch owner cancelled)</option>
            </select>
          </div>

          {/* Notes (Preserved on error) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-mono text-[#8e9379] uppercase">
              Report Notes (Optional, max 500 chars):
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={500}
              placeholder="e.g., Match concluded on time without incident, both teams present..."
              rows={2}
              className="w-full bg-[#111412] border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-[#8e9379] focus:outline-none focus:border-[#c3f400]"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-lg bg-[#c3f400] hover:bg-[#b0dc00] text-black font-headline font-bold text-xs uppercase tracking-wider transition-all disabled:opacity-50"
            >
              {isSubmitting ? "Submitting..." : "Submit Outcome Report"}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
