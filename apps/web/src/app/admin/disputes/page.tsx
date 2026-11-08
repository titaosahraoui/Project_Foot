"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  BookingOutcomeDispute,
  BookingTeamOutcomeType,
  TeamReliabilitySummary,
} from "@footconnect/shared";
import { api } from "@/lib/api";
import { formatAlgiersDateTime } from "@/lib/format-time";

interface AdminDisputeItem extends BookingOutcomeDispute {
  resolutionOutcome?: BookingTeamOutcomeType | null;
  teamOutcome?: {
    id: string;
    teamId: string;
    type: BookingTeamOutcomeType;
    state: string;
    responseDeadline: string;
    team?: {
      id: string;
      name: string;
    };
    outcomeReport?: {
      reportedAt: string;
      notes?: string | null;
    };
  };
}

export default function AdminDisputesPage() {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<"OPEN" | undefined>("OPEN");
  const [selectedDisputeId, setSelectedDisputeId] = useState<string | null>(null);

  // Form states - preserved on error
  const [selectedOutcome, setSelectedOutcome] = useState<BookingTeamOutcomeType>("COMPLETED");
  const [resolutionReason, setResolutionReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [resolveSuccess, setResolveSuccess] = useState<string | null>(null);

  // Fetch disputes
  const {
    data: disputes,
    isLoading,
    isRefetching,
  } = useQuery<AdminDisputeItem[]>({
    queryKey: ["admin-disputes", statusFilter],
    queryFn: () => api.getAdminBookingOutcomeDisputes(statusFilter),
    refetchInterval: 15000,
  });

  const selectedDispute = disputes?.find((d) => d.id === selectedDisputeId) ?? disputes?.[0];

  // Fetch affected team reliability
  const affectedTeamId = selectedDispute?.teamOutcome?.teamId;
  const { data: teamReliability } = useQuery<TeamReliabilitySummary>({
    queryKey: ["admin-team-reliability", affectedTeamId],
    queryFn: () => api.getTeamReliability(affectedTeamId!),
    enabled: !!affectedTeamId,
  });

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDispute) return;

    if (!resolutionReason.trim()) {
      setResolveError("Resolution reason is required (1-500 characters).");
      return;
    }

    setIsSubmitting(true);
    setResolveError(null);
    setResolveSuccess(null);

    try {
      await api.resolveAdminBookingOutcomeDispute(selectedDispute.id, {
        outcome: selectedOutcome,
        reason: resolutionReason.trim(),
      });

      setResolveSuccess(`Dispute resolved as ${selectedOutcome} successfully!`);
      // Reset reason on success only
      setResolutionReason("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-disputes"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-team-reliability", affectedTeamId] }),
        queryClient.invalidateQueries({ queryKey: ["viewer-action-queue"] }),
      ]);
    } catch (err: unknown) {
      // PRESERVE REASON INPUT ON ERROR: resolutionReason remains in state
      setResolveError(
        err instanceof Error ? err.message : "Failed to resolve dispute. Please verify input.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full text-white p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Top Breadcrumb & Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Link
                href="/"
                className="font-mono text-xs text-[#8e9379] hover:text-[#c3f400] transition-colors"
              >
                ← Back to Today
              </Link>
              <span className="text-[#8e9379]">/</span>
              <span className="font-mono text-xs text-[#c3f400] uppercase tracking-wider">
                Admin Center
              </span>
            </div>
            <h1 className="font-headline text-3xl font-black text-white tracking-tight">
              BOOKING OUTCOME DISPUTE QUEUE
            </h1>
            <p className="text-xs text-[#c4c9ac] font-mono mt-1">
              Objective outcome review & reliability adjudication panel
            </p>
          </div>

          {/* Navigation & Filter */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-lg bg-[#c3f400] text-black text-xs font-mono font-bold shadow-md shadow-[#c3f400]/20">
                Booking Outcome Disputes
              </span>
              <Link
                href="/admin/match-disputes"
                className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-lg border border-white/10 text-xs font-mono text-[#c4c9ac] hover:text-white hover:border-white/20 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
              >
                Match Result Disputes
              </Link>
            </div>

            {/* Filter Toggle */}
            <div className="flex items-center bg-[#151916] border border-white/10 rounded-lg p-1">
            <button
              onClick={() => setStatusFilter("OPEN")}
              className={`min-h-[44px] px-3.5 py-2 rounded-md font-mono text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400] ${
                statusFilter === "OPEN"
                  ? "bg-[#c3f400] text-black"
                  : "text-[#c4c9ac] hover:text-white"
              }`}
            >
              OPEN ONLY
            </button>
            <button
              onClick={() => setStatusFilter(undefined)}
              className={`min-h-[44px] px-3.5 py-2 rounded-md font-mono text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400] ${
                statusFilter === undefined
                  ? "bg-[#c3f400] text-black"
                  : "text-[#c4c9ac] hover:text-white"
              }`}
            >
              ALL DISPUTES
            </button>
          </div>
        </div>
      </div>

        {/* Global Explanatory Banner: Explicit Effect on Reliability */}
        <div className="bg-[#151916] border border-white/10 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-bold text-[#c3f400] uppercase tracking-wider">
              ⚖️ Adjudication Standard: Explicit Effect on Reliability
            </span>
            <span className="font-mono text-[11px] text-[#8e9379]">
              Recomputes affected team reliability projection atomically
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono text-xs">
            <div className="p-3 rounded-lg bg-black/40 border border-[#00fd93]/20">
              <span className="text-[#00fd93] font-bold block mb-1">COMPLETED</span>
              <span className="text-[#c4c9ac] block">+4 quarter-points</span>
              <span className="text-[10px] text-[#8e9379]">100% full match credit</span>
            </div>
            <div className="p-3 rounded-lg bg-black/40 border border-[#ffb200]/20">
              <span className="text-[#ffb200] font-bold block mb-1">LATE CANCELLATION</span>
              <span className="text-[#c4c9ac] block">+1 quarter-point</span>
              <span className="text-[10px] text-[#8e9379]">25% partial match credit</span>
            </div>
            <div className="p-3 rounded-lg bg-black/40 border border-[#ff5449]/20">
              <span className="text-[#ff5449] font-bold block mb-1">NO SHOW</span>
              <span className="text-[#c4c9ac] block">0 quarter-points</span>
              <span className="text-[10px] text-[#8e9379]">0% match credit (severe drop)</span>
            </div>
            <div className="p-3 rounded-lg bg-black/40 border border-white/10">
              <span className="text-white font-bold block mb-1">OWNER CANCELLATION</span>
              <span className="text-[#c4c9ac] block">Excluded Neutral</span>
              <span className="text-[10px] text-[#8e9379]">Not counted in reliability</span>
            </div>
          </div>
        </div>

        {/* Main Content: Dispute List + Dispute Detail Adjudication Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Dispute List (5 cols) */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between pb-1">
              <span className="font-mono text-xs text-[#8e9379] uppercase">
                Active Cases ({disputes?.length ?? 0})
              </span>
              {isRefetching && (
                <span className="font-mono text-[10px] text-[#c3f400]">Updating…</span>
              )}
            </div>

            {isLoading ? (
              <div className="p-8 text-center bg-[#111412] rounded-xl border border-white/5 font-mono text-xs text-[#8e9379]">
                Loading disputes…
              </div>
            ) : !disputes || disputes.length === 0 ? (
              <div className="p-8 text-center bg-[#111412] rounded-xl border border-white/5 space-y-2">
                <span className="text-2xl">🎉</span>
                <p className="font-headline font-bold text-white text-sm">Dispute Queue Clear</p>
                <p className="text-xs text-[#8e9379] font-mono">
                  There are no {statusFilter === "OPEN" ? "open" : ""} booking outcome disputes.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {disputes.map((dispute) => {
                  const isSelected = selectedDispute?.id === dispute.id;
                  const isDisputeOpen = dispute.status === "OPEN";

                  return (
                    <div
                      key={dispute.id}
                      onClick={() => {
                        setSelectedDisputeId(dispute.id);
                        setResolveError(null);
                        setResolveSuccess(null);
                      }}
                      className={`p-4 rounded-xl border cursor-pointer transition-all ${
                        isSelected
                          ? "bg-[#1d201e] border-[#c3f400] shadow-[0_0_15px_rgba(195,244,0,0.15)]"
                          : "bg-[#111412] border-white/5 hover:border-white/20"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-mono text-[11px] text-[#8e9379]">
                          Case #{dispute.id.slice(0, 8)}
                        </span>
                        <span
                          className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                            isDisputeOpen
                              ? "bg-[#ff5449]/10 text-[#ffb4ab] border border-[#ff5449]/30"
                              : "bg-[#00fd93]/10 text-[#00fd93] border border-[#00fd93]/30"
                          }`}
                        >
                          {dispute.status}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-headline font-bold text-white text-sm">
                            {dispute.teamOutcome?.team?.name ?? "Team Outcome"}
                          </span>
                          <span className="font-mono text-xs text-[#c3f400]">
                            {dispute.teamOutcome?.type}
                          </span>
                        </div>
                        <p className="text-xs text-[#c4c9ac] line-clamp-2 italic">
                          &quot;{dispute.reason}&quot;
                        </p>
                        <span className="font-mono text-[10px] text-[#8e9379] block pt-1">
                          Disputed: {formatAlgiersDateTime(dispute.createdAt)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Adjudication Detail Panel (7 cols) */}
          <div className="lg:col-span-7">
            {selectedDispute ? (
              <div className="bg-[#111412] border border-white/10 rounded-2xl p-6 space-y-6">
                {/* Panel Header */}
                <div className="flex items-start justify-between border-b border-white/10 pb-4">
                  <div>
                    <span className="font-mono text-xs text-[#8e9379] uppercase block mb-0.5">
                      Case Inspection
                    </span>
                    <h2 className="font-headline text-2xl font-bold text-white">
                      {selectedDispute.teamOutcome?.team?.name ?? "Team"} Adjudication
                    </h2>
                  </div>
                  <span
                    className={`font-mono text-xs font-bold px-2.5 py-1 rounded uppercase ${
                      selectedDispute.status === "OPEN"
                        ? "bg-[#ff5449]/10 text-[#ffb4ab] border border-[#ff5449]/30"
                        : "bg-[#00fd93]/10 text-[#00fd93] border border-[#00fd93]/30"
                    }`}
                  >
                    STATUS: {selectedDispute.status}
                  </span>
                </div>

                {/* Original Report Box */}
                <div className="p-4 rounded-xl bg-[#151916] border border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-xs border-b border-white/5 pb-1.5">
                    <span className="font-mono font-bold text-[#c3f400] uppercase">
                      1. ORIGINAL OWNER REPORT
                    </span>
                    <span className="font-mono text-[#8e9379]">
                      Reported: {formatAlgiersDateTime(selectedDispute.teamOutcome?.outcomeReport?.reportedAt ?? new Date())}
                    </span>
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[#c4c9ac]">Owner Reported Outcome:</span>
                      <span className="font-mono text-white font-bold">
                        {selectedDispute.teamOutcome?.type}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#c4c9ac]">Response Deadline:</span>
                      <span className="font-mono text-[#c4c9ac]">
                        {formatAlgiersDateTime(selectedDispute.teamOutcome?.responseDeadline ?? new Date())}
                      </span>
                    </div>
                    {selectedDispute.teamOutcome?.outcomeReport?.notes && (
                      <div className="bg-black/30 p-2 rounded mt-1">
                        <span className="text-[10px] font-mono text-[#8e9379] block">Owner Notes:</span>
                        <p className="text-white italic">
                          &quot;{selectedDispute.teamOutcome.outcomeReport.notes}&quot;
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Captain Dispute Box */}
                <div className="p-4 rounded-xl bg-[#ff5449]/10 border border-[#ff5449]/30 space-y-2">
                  <div className="flex items-center justify-between text-xs border-b border-[#ff5449]/20 pb-1.5">
                    <span className="font-mono font-bold text-[#ffb4ab] uppercase">
                      2. CAPTAIN DISPUTE EVIDENCE
                    </span>
                    <span className="font-mono text-[#ffb4ab]">
                      Submitted: {formatAlgiersDateTime(selectedDispute.createdAt)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono text-[#ffb4ab] block uppercase">
                      Captain Reason:
                    </span>
                    <p className="text-xs text-white bg-black/40 p-2.5 rounded border border-[#ff5449]/20 mt-1 leading-relaxed">
                      &quot;{selectedDispute.reason}&quot;
                    </p>
                  </div>
                </div>

                {/* Affected Team Reliability Counts */}
                <div className="p-4 rounded-xl bg-[#151916] border border-white/10 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-[#c4c9ac] uppercase">
                      3. TEAM RELIABILITY STATS & COUNTS
                    </span>
                    <span
                      className={`font-mono text-xs font-bold px-2 py-0.5 rounded border ${
                        teamReliability?.label === "RELIABLE"
                          ? "bg-[#00fd93]/10 border-[#00fd93]/30 text-[#00fd93]"
                          : teamReliability?.label === "AT_RISK"
                            ? "bg-[#ff5449]/10 border-[#ff5449]/30 text-[#ff5449]"
                            : "bg-[#c3f400]/10 border-[#c3f400]/30 text-[#c3f400]"
                      }`}
                    >
                      {teamReliability?.label ?? "NEW"}{" "}
                      {teamReliability?.percentage != null ? `(${teamReliability.percentage}%)` : ""}
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-2 text-center font-mono text-xs">
                    <div className="p-2 rounded bg-black/40 border border-white/5">
                      <span className="text-[10px] text-[#8e9379] block">COMPLETED</span>
                      <span className="text-white font-bold text-sm">
                        {teamReliability?.completed ?? 0}
                      </span>
                    </div>
                    <div className="p-2 rounded bg-black/40 border border-white/5">
                      <span className="text-[10px] text-[#8e9379] block">LATE CANCEL</span>
                      <span className="text-[#ffb200] font-bold text-sm">
                        {teamReliability?.lateCancellations ?? 0}
                      </span>
                    </div>
                    <div className="p-2 rounded bg-black/40 border border-white/5">
                      <span className="text-[10px] text-[#8e9379] block">NO SHOW</span>
                      <span className="text-[#ff5449] font-bold text-sm">
                        {teamReliability?.noShows ?? 0}
                      </span>
                    </div>
                    <div className="p-2 rounded bg-black/40 border border-white/5">
                      <span className="text-[10px] text-[#8e9379] block">RESOLVED</span>
                      <span className="text-white font-bold text-sm">
                        {teamReliability?.resolvedCount ?? 0}
                      </span>
                    </div>
                    <div className="p-2 rounded bg-black/40 border border-white/5">
                      <span className="text-[10px] text-[#8e9379] block">QPTS</span>
                      <span className="text-[#c3f400] font-bold text-sm">
                        {teamReliability?.earnedQuarterPoints ?? 0}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Resolution Audit or Resolution Form */}
                {selectedDispute.status === "RESOLVED" ? (
                  <div className="p-5 rounded-xl bg-[#00fd93]/10 border border-[#00fd93]/30 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-[#00fd93] font-bold uppercase">
                        ADJUDICATION RESOLVED
                      </span>
                      <span className="font-mono text-[11px] text-[#c4c9ac]">
                        {selectedDispute.resolvedAt ? formatAlgiersDateTime(selectedDispute.resolvedAt) : ""}
                      </span>
                    </div>
                    <p className="text-sm font-headline font-bold text-white">
                      Outcome Decided: {selectedDispute.resolutionOutcome ?? "RESOLVED"}
                    </p>
                    <div className="bg-black/40 p-2.5 rounded border border-white/10 text-xs">
                      <span className="text-[10px] font-mono text-[#8e9379] block">Resolution Reason:</span>
                      <p className="text-[#c4c9ac] italic">&quot;{selectedDispute.resolutionNotes}&quot;</p>
                    </div>
                  </div>
                ) : (
                  /* Admin Resolution Form */
                  <form onSubmit={handleResolveSubmit} className="space-y-4 pt-2">
                    <div className="border-b border-white/10 pb-2">
                      <span className="font-headline font-bold text-white text-base block">
                        Admin Resolution Decision
                      </span>
                      <p className="text-xs text-[#8e9379] mt-0.5">
                        Select final outcome and document factual justification. Recomputes team reliability atomically.
                      </p>
                    </div>

                    {resolveError && (
                      <div className="p-3 rounded-lg bg-[#ff5449]/10 border border-[#ff5449]/40 text-[#ffb4ab] text-xs">
                        <span className="font-bold block mb-0.5">Adjudication Error</span>
                        {resolveError}
                      </div>
                    )}

                    {resolveSuccess && (
                      <div className="p-3 rounded-lg bg-[#00fd93]/10 border border-[#00fd93]/40 text-[#00fd93] text-xs">
                        {resolveSuccess}
                      </div>
                    )}

                    {/* Outcome Choice */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-mono text-[#c4c9ac] uppercase">
                        Final Adjudicated Outcome:
                      </label>
                      <select
                        value={selectedOutcome}
                        onChange={(e) => setSelectedOutcome(e.target.value as BookingTeamOutcomeType)}
                        className="min-h-[44px] w-full bg-[#151916] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#c3f400]"
                      >
                        <option value="COMPLETED">COMPLETED (+4 quarter-points, 100%)</option>
                        <option value="LATE_CANCELLATION">LATE_CANCELLATION (+1 quarter-point, 25%)</option>
                        <option value="NO_SHOW">NO_SHOW (0 quarter-points, 0%)</option>
                        <option value="EXCLUDED_OWNER_CANCELLATION">
                          EXCLUDED_OWNER_CANCELLATION (Neutral / Excluded)
                        </option>
                      </select>
                    </div>

                    {/* Resolution Reason (Preserved on Error) */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-mono text-[#c4c9ac] uppercase">
                        Resolution Reason (1-500 characters, required):
                      </label>
                      <textarea
                        value={resolutionReason}
                        onChange={(e) => setResolutionReason(e.target.value)}
                        maxLength={500}
                        rows={3}
                        placeholder="State clear rationale for outcome resolution, evidence reviewed, referee statements..."
                        className="w-full bg-[#151916] border border-white/10 rounded-lg p-3 text-xs text-white placeholder-[#8e9379] focus:outline-none focus:border-[#c3f400]"
                      />
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={isSubmitting || !resolutionReason.trim()}
                        className="min-h-[44px] px-6 py-2.5 rounded-lg bg-[#c3f400] hover:bg-[#b0dc00] text-black font-headline font-bold text-xs uppercase tracking-wider transition-all disabled:opacity-50 shadow-[0_0_15px_rgba(195,244,0,0.2)] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        {isSubmitting ? "Resolving..." : "Adjudicate & Finalize Outcome"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <div className="p-12 text-center bg-[#111412] rounded-2xl border border-white/5 font-mono text-xs text-[#8e9379]">
                Select a dispute case from the left queue to review and adjudicate.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
