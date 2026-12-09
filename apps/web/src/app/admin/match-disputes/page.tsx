"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  MatchResultDisputeStatus,
  MatchResultSubmitterRole,
} from "@footconnect/shared";
import { api } from "@/lib/api";
import { formatAlgiersDateTime } from "@/lib/format-time";

interface AdminMatchDisputeDetail {
  id: string;
  matchId: string;
  openedById: string | null;
  reason: string;
  status: MatchResultDisputeStatus;
  resolutionNotes?: string | null;
  resolvedAt?: string | null;
  resolvedById?: string | null;
  resolvedHomeScore?: number | null;
  resolvedAwayScore?: number | null;
  createdAt: string;
  updatedAt: string;
  openedBy?: { id: string; displayName: string } | null;
  resolvedBy?: { id: string; displayName: string } | null;
  match?: {
    id: string;
    bookingId: string;
    startAt: string;
    endAt: string;
    format: string;
    status: string;
    homeTeam: { id: string; name: string };
    awayTeam: { id: string; name: string };
    homeCaptain: { id: string; displayName: string };
    awayCaptain: { id: string; displayName: string };
    pitchOwner: { id: string; displayName: string };
    booking?: {
      id: string;
      pitch?: {
        name: string;
        address?: string | null;
        city: string;
      };
    };
    resultSubmissions: Array<{
      id: string;
      submitterUserId: string;
      role: MatchResultSubmitterRole;
      homeScore: number;
      awayScore: number;
      submittedAt: string;
    }>;
    result?: {
      id: string;
      homeScore: number;
      awayScore: number;
      verificationMethod: string;
      verifiedAt: string;
    } | null;
  } | null;
}

export default function AdminMatchDisputesPage() {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<"OPEN" | undefined>("OPEN");
  const [selectedDisputeId, setSelectedDisputeId] = useState<string | null>(null);

  // Form states - preserved on error
  const [homeScore, setHomeScore] = useState<number>(0);
  const [awayScore, setAwayScore] = useState<number>(0);
  const [resolutionReason, setResolutionReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [resolveSuccess, setResolveSuccess] = useState<string | null>(null);

  // Fetch match result disputes
  const {
    data: disputes,
    isLoading,
    isRefetching,
  } = useQuery<AdminMatchDisputeDetail[]>({
    queryKey: ["admin-match-disputes", statusFilter],
    queryFn: () => api.getAdminMatchResultDisputes(statusFilter),
  });

  const selectedDispute =
    disputes?.find((d) => d.id === selectedDisputeId) ?? disputes?.[0];

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDispute) return;

    if (!resolutionReason.trim()) {
      setResolveError("Resolution reason is required (1-500 characters).");
      return;
    }

    if (homeScore < 0 || homeScore > 99 || awayScore < 0 || awayScore > 99) {
      setResolveError("Scores must be valid integers between 0 and 99.");
      return;
    }

    setIsSubmitting(true);
    setResolveError(null);
    setResolveSuccess(null);

    try {
      await api.resolveAdminMatchResultDispute(selectedDispute.id, {
        homeScore,
        awayScore,
        reason: resolutionReason.trim(),
      });

      setResolveSuccess(
        `Dispute resolved with official score ${homeScore} - ${awayScore} (ADMIN_RESOLVED).`,
      );
      // Reset reason on success only; retain form inputs on error
      setResolutionReason("");

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-match-disputes"] }),
        queryClient.invalidateQueries({
          queryKey: ["match-result-status", selectedDispute.matchId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["match", selectedDispute.matchId],
        }),
      ]);
    } catch (err: unknown) {
      // PRESERVE INPUTS ON ERROR
      setResolveError(
        err instanceof Error
          ? err.message
          : "Failed to resolve match dispute. Please verify input.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const getRoleLabel = (
    role: MatchResultSubmitterRole,
    match?: AdminMatchDisputeDetail["match"],
  ) => {
    switch (role) {
      case "HOME_CAPTAIN":
        return match?.homeTeam ? `${match.homeTeam.name} Captain` : "Home Captain";
      case "AWAY_CAPTAIN":
        return match?.awayTeam ? `${match.awayTeam.name} Captain` : "Away Captain";
      case "PITCH_OWNER":
        return "Pitch Owner";
      default:
        return role;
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
                className="font-mono text-xs text-outline hover:text-brand transition-colors"
              >
                ← Back to Today
              </Link>
              <span className="text-outline">/</span>
              <span className="font-mono text-xs text-brand uppercase tracking-wider">
                Admin Center
              </span>
            </div>
            <h1 className="font-headline text-3xl font-black text-white tracking-tight">
              MATCH RESULT DISPUTE QUEUE
            </h1>
            <p className="text-xs text-on-surface-variant font-mono mt-1">
              Three-party score consensus adjudication & administrative resolution panel
            </p>
          </div>

          {/* Navigation Tabs between Booking Outcome and Match Result disputes */}
          <div className="flex items-center gap-2">
            <Link
              href="/admin/disputes"
              className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-lg border border-white/10 text-xs font-mono text-on-surface-variant hover:text-white hover:border-white/20 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              Booking Outcome Disputes
            </Link>
            <span className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-lg bg-brand text-black text-xs font-mono font-bold shadow-md shadow-brand/20">
              Match Result Disputes
            </span>
          </div>
        </div>

        {/* Filter Toggle and Overview Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-panel border border-white/10 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-outline uppercase">FILTER STATUS:</span>
            <div className="flex items-center bg-black/40 border border-white/10 rounded-lg p-1">
              <button
                onClick={() => setStatusFilter("OPEN")}
                className={`min-h-[44px] px-3.5 py-2 rounded-md font-mono text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  statusFilter === "OPEN"
                    ? "bg-brand text-black"
                    : "text-on-surface-variant hover:text-white"
                }`}
              >
                OPEN ONLY
              </button>
              <button
                onClick={() => setStatusFilter(undefined)}
                className={`min-h-[44px] px-3.5 py-2 rounded-md font-mono text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  statusFilter === undefined
                    ? "bg-brand text-black"
                    : "text-on-surface-variant hover:text-white"
                }`}
              >
                ALL DISPUTES
              </button>
            </div>
          </div>

          <div className="font-mono text-xs text-outline">
            {isRefetching && <span className="text-brand mr-2">● Updating…</span>}
            Total Fixtures in Queue: <strong className="text-white">{disputes?.length ?? 0}</strong>
          </div>
        </div>

        {/* Main Split Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Dispute List */}
          <div className="lg:col-span-5 space-y-4">
            <h2 className="font-headline text-lg font-bold text-white flex items-center justify-between">
              <span>DISPUTED FIXTURES</span>
              <span className="text-xs font-mono text-outline">
                {disputes?.filter((d) => d.status === "OPEN").length ?? 0} Pending
              </span>
            </h2>

            {isLoading && (
              <div className="p-8 rounded-xl bg-surface-panel border border-white/10 text-center font-mono text-xs text-outline">
                <div className="w-6 h-6 border-2 border-brand border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                Loading dispute records…
              </div>
            )}

            {!isLoading && (!disputes || disputes.length === 0) && (
              <div className="p-8 rounded-xl bg-surface-panel border border-dashed border-white/10 text-center space-y-2">
                <span className="text-3xl">✓</span>
                <div className="font-headline text-base font-bold text-white">
                  NO MATCH DISPUTES IN QUEUE
                </div>
                <p className="text-xs text-outline font-mono">
                  All match score consensus branches are verified or resolved.
                </p>
              </div>
            )}

            {!isLoading &&
              disputes &&
              disputes.map((dispute) => {
                const isSelected = dispute.id === selectedDispute?.id;
                const isOpen = dispute.status === "OPEN";

                return (
                  <div
                    key={dispute.id}
                    onClick={() => {
                      setSelectedDisputeId(dispute.id);
                      setResolveError(null);
                      setResolveSuccess(null);
                    }}
                    className={`p-5 rounded-xl border cursor-pointer transition-all ${
                      isSelected
                        ? "bg-surface-container border-brand shadow-lg shadow-brand/5"
                        : "bg-surface-panel border-white/10 hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="font-headline text-base font-bold text-white truncate">
                        {dispute.match?.homeTeam?.name ?? "Home Team"} vs{" "}
                        {dispute.match?.awayTeam?.name ?? "Away Team"}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 ${
                          isOpen
                            ? "bg-alert/20 text-alert border border-alert/30"
                            : "bg-success/20 text-success border border-success/30"
                        }`}
                      >
                        {dispute.status}
                      </span>
                    </div>

                    <div className="font-mono text-xs text-outline space-y-1 mb-3">
                      <div>
                        🏟 {dispute.match?.booking?.pitch?.name ?? "Facility"} (
                        {dispute.match?.booking?.pitch?.city ?? "Algiers"})
                      </div>
                      <div>📅 {formatAlgiersDateTime(dispute.createdAt)}</div>
                      <div>
                        ⚖️ Disputed by:{" "}
                        <strong className="text-on-surface-variant">
                          {dispute.openedBy?.displayName ?? "Participant"}
                        </strong>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5 font-mono text-xs text-error truncate">
                      &quot;{dispute.reason}&quot;
                    </div>

                    {dispute.status === "RESOLVED" && dispute.resolvedHomeScore !== null && (
                      <div className="mt-2 text-right font-mono text-xs text-success">
                        Resolved: {dispute.resolvedHomeScore} - {dispute.resolvedAwayScore}{" "}
                        (ADMIN_RESOLVED)
                      </div>
                    )}
                  </div>
                );
              })}
          </div>

          {/* Right Column: Adjudication Panel */}
          <div className="lg:col-span-7 space-y-6">
            {!selectedDispute ? (
              <div className="p-12 rounded-xl bg-surface-panel border border-dashed border-white/10 text-center text-outline font-mono text-xs">
                Select a disputed fixture from the list to review submissions and adjudicate.
              </div>
            ) : (
              <div className="space-y-6">
                {/* Fixture Summary Card */}
                <div className="bg-surface-panel border border-white/10 rounded-2xl p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-4">
                    <div>
                      <span className="font-mono text-xs text-brand uppercase tracking-wider block">
                        Dispute Ref #{selectedDispute.id.slice(0, 8)}
                      </span>
                      <h3 className="font-headline text-2xl font-black text-white mt-0.5">
                        {selectedDispute.match?.homeTeam?.name} vs{" "}
                        {selectedDispute.match?.awayTeam?.name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-mono font-bold ${
                          selectedDispute.status === "OPEN"
                            ? "bg-alert/20 text-alert border border-alert/30"
                            : "bg-success/20 text-success border border-success/30"
                        }`}
                      >
                        {selectedDispute.status}
                      </span>
                    </div>
                  </div>

                  {/* Match Details Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
                    <div className="p-3 rounded-lg bg-black/40 border border-white/5">
                      <span className="text-outline block mb-1">HOME TEAM</span>
                      <strong className="text-white block">
                        {selectedDispute.match?.homeTeam?.name}
                      </strong>
                      <span className="text-[11px] text-outline">
                        Cap: {selectedDispute.match?.homeCaptain?.displayName}
                      </span>
                    </div>

                    <div className="p-3 rounded-lg bg-black/40 border border-white/5">
                      <span className="text-outline block mb-1">AWAY TEAM</span>
                      <strong className="text-white block">
                        {selectedDispute.match?.awayTeam?.name}
                      </strong>
                      <span className="text-[11px] text-outline">
                        Cap: {selectedDispute.match?.awayCaptain?.displayName}
                      </span>
                    </div>

                    <div className="p-3 rounded-lg bg-black/40 border border-white/5">
                      <span className="text-outline block mb-1">PITCH</span>
                      <strong className="text-white block truncate">
                        {selectedDispute.match?.booking?.pitch?.name ?? "Pitch"}
                      </strong>
                      <span className="text-[11px] text-outline">
                        Owner: {selectedDispute.match?.pitchOwner?.displayName}
                      </span>
                    </div>
                  </div>

                  {/* Submissions Comparison Grid */}
                  <div className="space-y-2 pt-2">
                    <span className="font-mono text-xs font-bold text-brand uppercase tracking-wider block">
                      Recorded Score Submissions
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {selectedDispute.match?.resultSubmissions &&
                      selectedDispute.match.resultSubmissions.length > 0 ? (
                        selectedDispute.match.resultSubmissions.map((sub) => (
                          <div
                            key={sub.id}
                            className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-1"
                          >
                            <span className="font-headline text-xs font-bold text-on-surface-variant block truncate">
                              {getRoleLabel(sub.role, selectedDispute.match)}
                            </span>
                            <div className="font-headline text-2xl font-black text-white">
                              {sub.homeScore} - {sub.awayScore}
                            </div>
                            <span className="font-mono text-[10px] text-outline block">
                              {formatAlgiersDateTime(sub.submittedAt)}
                            </span>
                            {/* Fast fill helper button */}
                            {selectedDispute.status === "OPEN" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setHomeScore(sub.homeScore);
                                  setAwayScore(sub.awayScore);
                                }}
                                className="mt-1 text-[10px] font-mono text-brand hover:underline"
                              >
                                Use This Score
                              </button>
                            )}
                          </div>
                        ))
                      ) : (
                        <div className="col-span-3 text-xs font-mono text-outline p-3 bg-black/30 rounded-lg">
                          No submissions recorded prior to dispute.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Dispute Reason Box */}
                  <div className="p-4 rounded-xl bg-alert/10 border border-alert/20 space-y-1">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-error font-bold">
                        ⚠️ Formal Dispute Lodged By: {selectedDispute.openedBy?.displayName ?? "Party"}
                      </span>
                      <span className="text-outline">
                        {formatAlgiersDateTime(selectedDispute.createdAt)}
                      </span>
                    </div>
                    <p className="font-mono text-xs text-white leading-relaxed">
                      &quot;{selectedDispute.reason}&quot;
                    </p>
                  </div>
                </div>

                {/* Already Resolved Banner */}
                {selectedDispute.status === "RESOLVED" && (
                  <div className="p-6 rounded-2xl bg-success/10 border border-success/30 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">✓</span>
                        <span className="font-headline text-base font-bold text-success uppercase">
                          DISPUTE OFFICIALLY RESOLVED (ADMIN_RESOLVED)
                        </span>
                      </div>
                      <span className="font-mono text-xs text-outline">
                        {selectedDispute.resolvedAt
                          ? formatAlgiersDateTime(selectedDispute.resolvedAt)
                          : ""}
                      </span>
                    </div>

                    <div className="flex items-center justify-center gap-6 py-2">
                      <span className="font-headline text-lg font-bold text-white">
                        {selectedDispute.match?.homeTeam?.name}
                      </span>
                      <span className="font-headline text-4xl font-black text-success px-6 py-1 rounded-xl bg-black/40 border border-success/40">
                        {selectedDispute.resolvedHomeScore} - {selectedDispute.resolvedAwayScore}
                      </span>
                      <span className="font-headline text-lg font-bold text-white">
                        {selectedDispute.match?.awayTeam?.name}
                      </span>
                    </div>

                    {selectedDispute.resolutionNotes && (
                      <div className="p-3 rounded-lg bg-black/40 border border-white/5 font-mono text-xs text-on-surface-variant">
                        <strong className="text-white block mb-0.5">Admin Resolution Notes:</strong>
                        &quot;{selectedDispute.resolutionNotes}&quot;
                      </div>
                    )}
                  </div>
                )}

                {/* Adjudication Form (When OPEN) */}
                {selectedDispute.status === "OPEN" && (
                  <div className="bg-surface-panel border border-white/10 rounded-2xl p-6 space-y-6">
                    <div className="border-b border-white/10 pb-4">
                      <span className="font-mono text-xs font-bold text-brand uppercase tracking-wider block">
                        Admin Action Required
                      </span>
                      <h4 className="font-headline text-xl font-bold text-white mt-0.5">
                        RESOLVE MATCH RESULT & VERIFY FIXTURE
                      </h4>
                      <p className="text-xs text-on-surface-variant font-mono mt-1">
                        Determines the final official score, records MatchResult as ADMIN_RESOLVED,
                        and verifies the match subject to booking outcome clearance.
                      </p>
                    </div>

                    {resolveError && (
                      <div className="p-4 rounded-xl bg-alert/15 border border-alert/30 text-error text-xs font-mono">
                        ⚠️ {resolveError}
                      </div>
                    )}

                    {resolveSuccess && (
                      <div className="p-4 rounded-xl bg-success/15 border border-success/30 text-success text-xs font-mono">
                        ✓ {resolveSuccess}
                      </div>
                    )}

                    <form onSubmit={handleResolveSubmit} className="space-y-6">
                      {/* Score inputs */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="p-4 rounded-xl bg-black/40 border border-white/10 space-y-2">
                          <span className="font-headline text-xs font-bold text-white uppercase block truncate">
                            {selectedDispute.match?.homeTeam?.name ?? "Home Team"} Score
                          </span>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setHomeScore((prev) => Math.max(0, prev - 1))}
                              disabled={isSubmitting || homeScore <= 0}
                              className="w-10 h-10 rounded-lg bg-surface-container-high hover:bg-surface-hover text-white font-bold"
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
                              disabled={isSubmitting}
                              className="flex-1 text-center font-headline text-2xl font-bold bg-surface-panel text-brand border border-white/15 rounded-lg py-2 focus:outline-none focus:border-brand"
                            />
                            <button
                              type="button"
                              onClick={() => setHomeScore((prev) => Math.min(99, prev + 1))}
                              disabled={isSubmitting || homeScore >= 99}
                              className="w-10 h-10 rounded-lg bg-surface-container-high hover:bg-surface-hover text-white font-bold"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="p-4 rounded-xl bg-black/40 border border-white/10 space-y-2">
                          <span className="font-headline text-xs font-bold text-white uppercase block truncate">
                            {selectedDispute.match?.awayTeam?.name ?? "Away Team"} Score
                          </span>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setAwayScore((prev) => Math.max(0, prev - 1))}
                              disabled={isSubmitting || awayScore <= 0}
                              className="w-10 h-10 rounded-lg bg-surface-container-high hover:bg-surface-hover text-white font-bold"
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
                              disabled={isSubmitting}
                              className="flex-1 text-center font-headline text-2xl font-bold bg-surface-panel text-brand border border-white/15 rounded-lg py-2 focus:outline-none focus:border-brand"
                            />
                            <button
                              type="button"
                              onClick={() => setAwayScore((prev) => Math.min(99, prev + 1))}
                              disabled={isSubmitting || awayScore >= 99}
                              className="w-10 h-10 rounded-lg bg-surface-container-high hover:bg-surface-hover text-white font-bold"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Resolution Reason */}
                      <div className="space-y-2">
                        <label className="block font-headline text-xs font-bold text-white uppercase tracking-wider">
                          Resolution Rationale & Audit Reason (1 - 500 characters)*
                        </label>
                        <textarea
                          rows={3}
                          value={resolutionReason}
                          onChange={(e) => setResolutionReason(e.target.value)}
                          placeholder="Document your review findings (e.g., verified with pitch security footage, both captains confirmed verbally, etc.)…"
                          disabled={isSubmitting}
                          maxLength={500}
                          className="w-full bg-black/40 text-white border border-white/15 rounded-xl p-3.5 text-xs font-mono focus:outline-none focus:border-brand placeholder:text-outline"
                        />
                        <div className="text-right font-mono text-[11px] text-outline">
                          {resolutionReason.length} / 500
                        </div>
                      </div>

                      {/* Submit Resolution */}
                      <div className="flex items-center justify-end gap-3 pt-2">
                        <button
                          type="submit"
                          disabled={isSubmitting || !resolutionReason.trim()}
                          className="min-h-[44px] px-6 py-3 rounded-xl bg-brand text-black font-headline text-xs font-bold uppercase tracking-wider hover:bg-brand-press active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none flex items-center gap-2 shadow-lg shadow-brand/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                        >
                          {isSubmitting ? (
                            <>
                              <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                              <span>RESOLVING DISPUTE…</span>
                            </>
                          ) : (
                            <span>RESOLVE AS {homeScore} - {awayScore} (ADMIN_RESOLVED)</span>
                          )}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
