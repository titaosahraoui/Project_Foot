"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { MatchSummary, PaginatedMatches } from "@footconnect/shared";
import { api } from "@/lib/api";
import { formatAlgiersTime, utcIsoToAlgiersLocal } from "@/lib/format-time";
import { formatDzd } from "@/lib/format-money";

interface TodayScheduleCardProps {
  pitchIdFilter?: string | null;
}

export function TodayScheduleCard({ pitchIdFilter }: TodayScheduleCardProps) {
  const [viewMode, setViewMode] = useState<"today" | "all_upcoming">("today");

  const {
    data: matchesData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<PaginatedMatches>({
    queryKey: ["owner-schedule-matches", pitchIdFilter],
    queryFn: () =>
      api.getOwnerMatches({
        pitchId: pitchIdFilter ?? undefined,
        state: "upcoming",
        page: 1,
        pageSize: 50,
      }),
    refetchInterval: 15000,
  });

  const allUpcoming = matchesData?.items ?? [];
  const todayAlgiersStr = utcIsoToAlgiersLocal(new Date().toISOString()).dateStr;

  const todayMatches = allUpcoming.filter((m) => {
    const matchDateStr = utcIsoToAlgiersLocal(m.startAt).dateStr;
    return matchDateStr === todayAlgiersStr;
  });

  const displayedMatches = viewMode === "today" ? todayMatches : allUpcoming;

  return (
    <section
      aria-labelledby="today-schedule-heading"
      className="layer-1 rounded-xl p-5 md:p-6 border border-white/5 transition-all"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/5">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#c3f400] uppercase tracking-wider">
              Facility Schedule
            </span>
            <span className="font-mono text-[10px] text-[#8e9379] px-2 py-0.5 rounded bg-white/5">
              Africa/Algiers (UTC+1)
            </span>
          </div>
          <h2
            id="today-schedule-heading"
            className="font-headline text-xl md:text-2xl font-bold text-white mt-0.5 tracking-tight"
          >
            Today&apos;s Match Schedule
          </h2>
        </div>

        <div className="flex items-center gap-1.5 bg-[#141815] p-1 rounded-lg border border-white/5 text-xs font-headline font-semibold">
          <button
            type="button"
            onClick={() => setViewMode("today")}
            className={`min-h-[44px] px-4 py-2 rounded-md transition-all inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400] ${
              viewMode === "today"
                ? "bg-[#c3f400] text-[#161e00] shadow-[0_0_10px_rgba(195,244,0,0.3)]"
                : "text-[#c4c9ac] hover:text-white"
            }`}
            aria-pressed={viewMode === "today"}
          >
            Today ({todayMatches.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode("all_upcoming")}
            className={`min-h-[44px] px-4 py-2 rounded-md transition-all inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400] ${
              viewMode === "all_upcoming"
                ? "bg-[#c3f400] text-[#161e00] shadow-[0_0_10px_rgba(195,244,0,0.3)]"
                : "text-[#c4c9ac] hover:text-white"
            }`}
            aria-pressed={viewMode === "all_upcoming"}
          >
            All Upcoming ({allUpcoming.length})
          </button>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="py-8 flex flex-col gap-3" aria-busy="true" aria-label="Loading schedule">
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className="h-20 bg-white/5 rounded-lg animate-pulse border border-white/5"
            />
          ))}
        </div>
      )}

      {/* Error State */}
      {!isLoading && isError && (
        <div
          role="alert"
          className="py-6 px-4 my-4 rounded-lg bg-[#93000a]/20 border border-[#ffb4ab]/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left"
        >
          <div>
            <p className="text-sm font-semibold text-[#ffb4ab]">
              Failed to load match schedule
            </p>
            <p className="text-xs text-[#c4c9ac] mt-0.5">
              {error instanceof Error ? error.message : "Network error or API unreachable"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refetch()}
            className="min-h-[44px] px-5 py-2.5 rounded-lg text-xs font-headline font-bold uppercase tracking-wider bg-[#ffb4ab] text-[#690005] hover:bg-white transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white flex items-center justify-center"
          >
            Retry Request
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !isError && displayedMatches.length === 0 && (
        <div className="py-10 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center text-2xl mb-3 text-[#8e9379]">
            ⚽
          </div>
          <h3 className="font-headline text-lg font-bold text-white">
            {viewMode === "today"
              ? "No Matches Scheduled for Today"
              : "No Upcoming Matches Scheduled"}
          </h3>
          <p className="text-xs text-[#c4c9ac] max-w-sm mt-1">
            {viewMode === "today"
              ? "Your pitch slots are currently open for today. When players confirm challenges, kickoff times appear here automatically."
              : "No upcoming fixtures are currently queued across your stadium pitches."}
          </p>
        </div>
      )}

      {/* Match Rows */}
      {!isLoading && !isError && displayedMatches.length > 0 && (
        <ul className="divide-y divide-white/5 mt-3" aria-label="Scheduled matches list">
          {displayedMatches.map((match: MatchSummary) => {
            return (
              <li
                key={match.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02] px-2 rounded-lg transition-colors"
              >
                <div className="flex items-start sm:items-center gap-3">
                  <div className="bg-[#1d201e] border border-white/10 rounded-md px-2.5 py-1.5 text-center min-w-[70px]">
                    <span className="font-mono text-xs font-bold text-[#c3f400] block">
                      {formatAlgiersTime(match.startAt)}
                    </span>
                    <span className="text-[10px] text-[#8e9379] font-mono block">
                      {formatAlgiersTime(match.endAt)}
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-headline text-base font-bold text-white tracking-wide">
                        {match.homeTeam.name}
                      </span>
                      <span className="text-xs text-[#8e9379] font-mono font-bold">vs</span>
                      <span className="font-headline text-base font-bold text-white tracking-wide">
                        {match.awayTeam.name}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-[#c4c9ac]">
                      <span>🏟️ {match.pitch.name}</span>
                      <span>•</span>
                      <span className="font-mono text-[11px] uppercase text-[#8e9379]">
                        {match.format.replace(/_/g, " ")}
                      </span>
                      <span>•</span>
                      <span className="font-mono text-[11px] text-[#00fd93]">
                        {formatDzd(match.priceAmountMinor)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end sm:self-center">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#00fd93]/15 text-[#00fd93] border border-[#00fd93]/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#00fd93] animate-pulse" />
                    CONFIRMED
                  </span>
                  <Link
                    href={`/matches/${match.id}`}
                    className="min-h-[44px] inline-flex items-center justify-center text-xs font-semibold px-4 py-2 rounded bg-white/5 hover:bg-white/10 text-white border border-white/10 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                  >
                    View Details
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
