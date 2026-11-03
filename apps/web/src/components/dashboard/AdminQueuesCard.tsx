"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export function AdminQueuesCard() {
  const {
    data: outcomeDisputes,
    isLoading: loadingOutcomes,
    isError: errorOutcomes,
    refetch: refetchOutcomes,
  } = useQuery({
    queryKey: ["admin-outcome-disputes-count"],
    queryFn: () => api.getAdminBookingOutcomeDisputes("OPEN"),
    refetchInterval: 15000,
  });

  const {
    data: matchDisputes,
    isLoading: loadingMatches,
    isError: errorMatches,
    refetch: refetchMatches,
  } = useQuery({
    queryKey: ["admin-match-disputes-count"],
    queryFn: () => api.getAdminMatchResultDisputes("OPEN"),
    refetchInterval: 15000,
  });

  const outcomeCount = outcomeDisputes?.length ?? 0;
  const matchCount = matchDisputes?.length ?? 0;
  const totalOpen = outcomeCount + matchCount;

  return (
    <section
      aria-labelledby="admin-queues-heading"
      className="layer-1 rounded-xl p-5 md:p-6 border border-[#c3f400]/20 bg-gradient-to-r from-[#141C14] to-[#1a2318] transition-all"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#c3f400] uppercase tracking-wider">
              Administrator Access
            </span>
            <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-[#c3f400] text-[#161e00]">
              SYSTEM ADMIN
            </span>
          </div>
          <h2
            id="admin-queues-heading"
            className="font-headline text-xl md:text-2xl font-bold text-white mt-0.5 tracking-tight"
          >
            Administrative Dispute Queues
          </h2>
          <p className="text-xs text-[#c4c9ac] mt-0.5">
            Direct audited escalation queues for booking attendance disputes and competitive score consensus conflicts.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center font-mono text-xs text-[#c4c9ac]">
          <span>Total Open Cases:</span>
          <span
            className={`font-bold px-2 py-0.5 rounded ${
              totalOpen > 0
                ? "bg-[#ff5449]/20 text-[#ff5449] border border-[#ff5449]/30"
                : "bg-white/10 text-white"
            }`}
          >
            {loadingOutcomes || loadingMatches ? "…" : totalOpen}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
        {/* Booking Outcome Disputes Queue */}
        <div className="p-4 rounded-lg bg-[#111412] border border-white/5 hover:border-[#c3f400]/40 transition-all flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-semibold text-[#c3f400] uppercase">
                M10 Dispute Queue
              </span>
              <span
                className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full ${
                  outcomeCount > 0
                    ? "bg-[#ff5449]/20 text-[#ff5449] border border-[#ff5449]/30"
                    : "bg-white/5 text-[#8e9379]"
                }`}
              >
                {loadingOutcomes ? "Loading…" : `${outcomeCount} Open`}
              </span>
            </div>
            <h3 className="font-headline text-lg font-bold text-white mt-2">
              Booking Outcome Disputes
            </h3>
            <p className="text-xs text-[#c4c9ac] mt-1">
              Review captain-contested attendance records (No-Show, Late Cancellation, Completed) with verified reliability impact.
            </p>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <Link
              href="/admin/disputes"
              className="min-h-[44px] inline-flex items-center justify-center px-4 py-2 rounded-md bg-[#c3f400] text-[#161e00] font-headline text-xs font-bold uppercase tracking-wider hover:bg-[#abd600] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
            >
              Open Booking Dispute Queue →
            </Link>
            {errorOutcomes && (
              <button
                type="button"
                onClick={() => void refetchOutcomes()}
                className="min-h-[44px] px-3 py-1.5 text-xs text-[#ffb4ab] underline hover:text-white inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffb4ab] rounded"
              >
                Retry
              </button>
            )}
          </div>
        </div>

        {/* Match Result Disputes Queue */}
        <div className="p-4 rounded-lg bg-[#111412] border border-white/5 hover:border-[#c3f400]/40 transition-all flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-semibold text-[#ffb200] uppercase">
                M11 Dispute Queue
              </span>
              <span
                className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full ${
                  matchCount > 0
                    ? "bg-[#ffb200]/20 text-[#ffb200] border border-[#ffb200]/30"
                    : "bg-white/5 text-[#8e9379]"
                }`}
              >
                {loadingMatches ? "Loading." : `${matchCount} Open`}
              </span>
            </div>
            <h3 className="font-headline text-lg font-bold text-white mt-2">
              Match Result Disputes
            </h3>
            <p className="text-xs text-[#c4c9ac] mt-1">
              Resolve conflicting scores between team captains and pitch owners, or unblock gated verified score ratings.
            </p>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <Link
              href="/admin/match-disputes"
              className="min-h-[44px] inline-flex items-center justify-center px-4 py-2 rounded-md bg-[#ffb200] text-[#1f1400] font-headline text-xs font-bold uppercase tracking-wider hover:bg-[#ffc233] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffb200]"
            >
              Open Match Dispute Queue →
            </Link>
            {errorMatches && (
              <button
                type="button"
                onClick={() => void refetchMatches()}
                className="min-h-[44px] px-3 py-1.5 text-xs text-[#ffb4ab] underline hover:text-white inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffb200] rounded"
              >
                Retry
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
