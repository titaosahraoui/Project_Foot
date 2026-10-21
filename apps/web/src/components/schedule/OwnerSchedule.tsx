"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { MatchStatus, MatchSummary, PaginatedMatches } from "@footconnect/shared";
import { api } from "@/lib/api";
import { formatDzd } from "@/lib/format-money";

export function OwnerSchedule() {
  const [filterState, setFilterState] = useState<"upcoming" | "past" | "all">("upcoming");

  const queryFilter = filterState === "all" ? undefined : filterState;

  const {
    data: matchesData,
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useQuery<PaginatedMatches>({
    queryKey: ["owner-matches", filterState],
    queryFn: () =>
      api.getOwnerMatches({
        page: 1,
        pageSize: 50,
        state: queryFilter,
      }),
    refetchInterval: 20000,
  });

  const matches = matchesData?.items ?? [];

  const isForbidden =
    (error as any)?.status === 403 ||
    error?.message?.toLowerCase().includes("forbidden") ||
    error?.message?.toLowerCase().includes("permission");

  const getStatusBadge = (status: MatchStatus) => {
    switch (status) {
      case "SCHEDULED":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#00fd93]/15 text-[#00fd93] border border-[#00fd93]/30">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00fd93] animate-pulse" />
            CONFIRMED
          </span>
        );
      case "CANCELLED":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#ff5449]/15 text-[#ff5449] border border-[#ff5449]/30">
            CANCELLED
          </span>
        );
      case "NO_SHOW":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#ffb200]/15 text-[#ffb200] border border-[#ffb200]/30">
            NO-SHOW
          </span>
        );
      case "VERIFIED":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#00fd93]/20 text-[#00fd93] border border-[#00fd93]/40">
            VERIFIED
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-white/10 text-[#c4c9ac] border border-white/10">
            {status.replace(/_/g, " ")}
          </span>
        );
    }
  };

  return (
    <div className="layer-1 rounded-xl p-6 border border-white/5 glow-hover transition-all">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/5">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#c3f400] uppercase tracking-wider">
              FACILITY SCHEDULE
            </span>
            <span className="font-mono text-[10px] text-[#8e9379] px-2 py-0.5 rounded bg-white/5">
              AFRICA/ALGIERS (UTC+1)
            </span>
          </div>
          <h3 className="font-headline text-2xl font-bold text-white mt-1">
            CONFIRMED MATCH FIXTURES
          </h3>
          <p className="text-xs text-[#c4c9ac] mt-0.5">
            Confirmed challenges scheduled across your pitches with tactical lineups & commercial tracking.
          </p>
        </div>

        {/* Tab Filters */}
        <div className="flex items-center gap-1.5 bg-[#141815] p-1 rounded-lg border border-white/5 text-xs font-headline font-semibold">
          <button
            onClick={() => setFilterState("upcoming")}
            className={`px-3 py-1.5 rounded-md transition-all ${
              filterState === "upcoming"
                ? "bg-[#272b29] text-[#c3f400] shadow-sm"
                : "text-[#c4c9ac] hover:text-white"
            }`}
          >
            Upcoming
          </button>
          <button
            onClick={() => setFilterState("all")}
            className={`px-3 py-1.5 rounded-md transition-all ${
              filterState === "all"
                ? "bg-[#272b29] text-white shadow-sm"
                : "text-[#c4c9ac] hover:text-white"
            }`}
          >
            All Matches
          </button>
          <button
            onClick={() => setFilterState("past")}
            className={`px-3 py-1.5 rounded-md transition-all ${
              filterState === "past"
                ? "bg-[#272b29] text-[#8e9379] shadow-sm"
                : "text-[#c4c9ac] hover:text-white"
            }`}
          >
            Past
          </button>
        </div>
      </div>

      {/* Content Area */}
      {isForbidden ? (
        <div className="py-12 border border-[#ff5449]/20 rounded-xl bg-[#ff5449]/5 flex flex-col items-center justify-center text-center p-6 mt-4">
          <span className="text-3xl mb-2">🔒</span>
          <h4 className="font-headline text-lg font-bold text-[#ffb4ab]">
            ACCESS RESTRICTED
          </h4>
          <p className="text-xs text-[#c4c9ac] max-w-md mt-1 mb-4">
            You must be logged in as an authorized pitch owner or facility administrator to view this match schedule.
          </p>
          <button
            onClick={() => void refetch()}
            className="px-4 py-2 bg-[#272b29] hover:bg-[#343a37] text-white rounded-lg text-xs font-headline font-bold uppercase transition-all"
          >
            Retry Authorization
          </button>
        </div>
      ) : error ? (
        <div className="py-12 border border-[#ff5449]/20 rounded-xl bg-[#ff5449]/5 flex flex-col items-center justify-center text-center p-6 mt-4">
          <span className="text-3xl mb-2">⚠️</span>
          <h4 className="font-headline text-lg font-bold text-[#ffb4ab]">
            FAILED TO RETRIEVE SCHEDULE
          </h4>
          <p className="text-xs text-[#c4c9ac] max-w-md mt-1 mb-4">
            {error instanceof Error ? error.message : "Unable to load owner match schedule."}
          </p>
          <button
            onClick={() => void refetch()}
            className="px-4 py-2 bg-[#272b29] hover:bg-[#343a37] text-white rounded-lg text-xs font-headline font-bold uppercase transition-all"
          >
            Retry Connection
          </button>
        </div>
      ) : isLoading ? (
        <div className="py-16 flex flex-col items-center justify-center text-center">
          <div className="w-7 h-7 border-2 border-[#c3f400] border-t-transparent rounded-full animate-spin mb-3" />
          <span className="text-xs text-[#8e9379] font-mono">Loading pitch schedule in Algiers time…</span>
        </div>
      ) : matches.length === 0 ? (
        <div className="py-12 border border-dashed border-white/10 rounded-xl flex flex-col items-center justify-center text-center p-6 mt-4">
          <span className="text-3xl mb-2">🏟️</span>
          <h4 className="font-headline text-lg font-bold text-white">
            NO FIXTURES SCHEDULED
          </h4>
          <p className="text-xs text-[#c4c9ac] max-w-sm mt-1">
            {filterState === "upcoming"
              ? "There are currently no confirmed matches on your calendar. When reservations are confirmed, they appear here."
              : "No matches found for this filter criteria."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 mt-5">
          {matches.map((match) => {
            const isCancelled = match.status === "CANCELLED";
            const isNoShow = match.status === "NO_SHOW";

            return (
              <div
                key={match.id}
                className={`p-5 rounded-xl border transition-all ${
                  isCancelled
                    ? "bg-[#ff5449]/5 border-[#ff5449]/20"
                    : isNoShow
                      ? "bg-[#ffb200]/5 border-[#ffb200]/20"
                      : "bg-[#141815] border-white/5 hover:border-[#c3f400]/40 glow-hover"
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left: Timing & Status */}
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 bg-[#1d201e] px-3 py-1.5 rounded-lg border border-white/5">
                      <span className="text-[#c3f400] text-sm">📅</span>
                      <span className="font-headline text-sm font-bold text-white tracking-wide">
                        {match.algiersDateLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 bg-[#1d201e] px-3 py-1.5 rounded-lg border border-white/5">
                      <span className="text-[#00fd93] text-sm">⏰</span>
                      <span className="font-mono text-sm font-bold text-[#00fd93]">
                        {match.algiersKickoffLabel}
                      </span>
                      <span className="font-mono text-xs text-[#8e9379]">
                        ({match.algiersTimeRangeLabel})
                      </span>
                    </div>

                    {getStatusBadge(match.status)}
                  </div>

                  {/* Right: Pitch & Format Badges */}
                  <div className="flex items-center gap-2 text-xs font-mono">
                    <span className="px-2.5 py-1 bg-white/5 text-[#c4c9ac] rounded-md border border-white/5">
                      {match.pitch.name} ({match.pitch.surface.replace(/_/g, " ")})
                    </span>
                    <span className="px-2.5 py-1 bg-white/5 text-[#c3f400] rounded-md border border-white/5 font-semibold">
                      {match.format.replace(/_/g, " ")}
                    </span>
                  </div>
                </div>

                {/* Matchup Banner */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-4 pt-4 border-t border-white/5">
                  <div className="flex items-center gap-6 w-full sm:w-auto justify-between sm:justify-start">
                    {/* Home Team */}
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#1d201e] border-2 border-[#c3f400] flex items-center justify-center font-headline text-sm font-bold text-[#c3f400]">
                        {match.homeTeam.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-headline text-base font-bold text-white leading-tight">
                          {match.homeTeam.name}
                        </div>
                        <div className="font-mono text-[11px] text-[#8e9379]">
                          ELO {match.homeTeam.elo} · Cap: {match.homeCaptain.displayName}
                        </div>
                      </div>
                    </div>

                    {/* VS */}
                    <div className="px-2.5 py-1 bg-[#272b29] text-[#c4c9ac] font-headline text-xs font-bold rounded">
                      VS
                    </div>

                    {/* Away Team */}
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#1d201e] border-2 border-[#ffb200] flex items-center justify-center font-headline text-sm font-bold text-[#ffb200]">
                        {match.awayTeam.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-headline text-base font-bold text-white leading-tight">
                          {match.awayTeam.name}
                        </div>
                        <div className="font-mono text-[11px] text-[#8e9379]">
                          ELO {match.awayTeam.elo} · Cap: {match.awayCaptain.displayName}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Commercial & Detail Action */}
                  <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 pt-3 sm:pt-0 border-white/5">
                    <div className="text-right">
                      <div className="font-mono text-sm font-bold text-[#00fd93]">
                        {formatDzd(match.priceAmountMinor)}
                      </div>
                      <div className="font-mono text-[10px] text-[#8e9379] uppercase">
                        {match.paymentStatus.replace(/_/g, " ")}
                      </div>
                    </div>

                    <Link
                      href={`/matches/${match.id}`}
                      className="px-4 py-2 bg-[#272b29] hover:bg-[#343a37] text-white hover:text-[#c3f400] rounded-lg text-xs font-headline font-bold uppercase tracking-wider transition-all flex items-center gap-1.5"
                    >
                      <span>DETAILS & SQUADS</span>
                      <span>→</span>
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
