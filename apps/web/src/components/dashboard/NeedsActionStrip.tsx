"use client";

import React from "react";
import Link from "next/link";
import type { ViewerActionQueueResponse, ViewerActionQueueItem } from "@footconnect/shared";
import { formatAlgiersDeadline } from "@/lib/format-time";

interface NeedsActionStripProps {
  actionQueue?: ViewerActionQueueResponse;
  isLoading: boolean;
  onSelectBooking?: (bookingId: string) => void;
}

export function NeedsActionStrip({
  actionQueue,
  isLoading,
  onSelectBooking,
}: NeedsActionStripProps) {
  if (isLoading) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading actions queue"
        className="w-full h-14 rounded-xl bg-white/5 animate-pulse border border-white/5"
      />
    );
  }

  const items = actionQueue?.items ?? [];
  const actionableItems = items.filter(
    (item) =>
      item.type === "OWNER_CONFIRMATION" ||
      item.type === "OWNER_REPORT" ||
      item.type === "OWNER_SCORE",
  );

  if (actionableItems.length === 0) {
    return null;
  }

  const pendingConfirmations = actionableItems.filter(
    (i) => i.type === "OWNER_CONFIRMATION",
  );
  const pendingReports = actionableItems.filter((i) => i.type === "OWNER_REPORT");
  const pendingScores = actionableItems.filter((i) => i.type === "OWNER_SCORE");

  return (
    <section
      aria-label="Needs Action Strip"
      className="rounded-xl border border-[#c3f400]/40 bg-[#161f14]/80 backdrop-blur-md p-4 md:p-5 shadow-[0_0_20px_rgba(195,244,0,0.12)] flex flex-col gap-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-2.5 w-2.5 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#c3f400] opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#c3f400]" />
          </span>
          <h2 className="font-headline text-base font-bold text-white tracking-wide uppercase">
            NEEDS ACTION ({actionableItems.length})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          {pendingConfirmations.length > 0 && (
            <span className="px-2 py-0.5 rounded bg-[#c3f400]/20 text-[#c3f400] border border-[#c3f400]/30 font-semibold">
              {pendingConfirmations.length} Pending Booking{pendingConfirmations.length > 1 ? "s" : ""}
            </span>
          )}
          {pendingReports.length > 0 && (
            <span className="px-2 py-0.5 rounded bg-[#00fd93]/20 text-[#00fd93] border border-[#00fd93]/30 font-semibold">
              {pendingReports.length} Outcome{pendingReports.length > 1 ? "s" : ""} Due
            </span>
          )}
          {pendingScores.length > 0 && (
            <span className="px-2 py-0.5 rounded bg-[#ffb200]/20 text-[#ffb200] border border-[#ffb200]/30 font-semibold">
              {pendingScores.length} Score{pendingScores.length > 1 ? "s" : ""} Due
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {actionableItems.slice(0, 6).map((item: ViewerActionQueueItem) => {
          const deadlineInfo = item.deadline ? formatAlgiersDeadline(item.deadline) : null;

          return (
            <div
              key={item.id}
              className="bg-[#0f1410] border border-white/10 rounded-lg p-3.5 flex flex-col justify-between gap-3 hover:border-white/20 transition-all"
            >
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-mono text-[10px] uppercase font-bold px-2 py-0.5 rounded border ${
                      item.type === "OWNER_CONFIRMATION"
                        ? "bg-[#c3f400]/15 text-[#c3f400] border-[#c3f400]/30"
                        : item.type === "OWNER_REPORT"
                          ? "bg-[#00fd93]/15 text-[#00fd93] border-[#00fd93]/30"
                          : "bg-[#ffb200]/15 text-[#ffb200] border-[#ffb200]/30"
                    }`}
                  >
                    {item.type === "OWNER_CONFIRMATION"
                      ? "Booking Confirmation"
                      : item.type === "OWNER_REPORT"
                        ? "Report Outcome"
                        : "Submit Score"}
                  </span>

                  {deadlineInfo && (
                    <span
                      className={`font-mono text-[11px] font-bold ${
                        deadlineInfo.isUrgent
                          ? "text-[#ff5449] animate-pulse"
                          : "text-[#c4c9ac]"
                      }`}
                    >
                      ⏳ {deadlineInfo.relative}
                    </span>
                  )}
                </div>

                <div className="font-headline text-sm font-bold text-white mt-1">
                  {item.pitchName ?? "Stadium Pitch"}
                </div>
                <div className="text-xs text-[#c4c9ac] font-medium line-clamp-1">
                  {item.description || item.title}
                </div>
              </div>

              <div className="pt-2 border-t border-white/5 flex items-center justify-end">
                {item.type === "OWNER_CONFIRMATION" ? (
                  <Link
                    href="/requests"
                    className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-md font-headline text-xs font-bold uppercase tracking-wider bg-[#c3f400] text-[#161e00] hover:bg-[#abd600] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    Review Request →
                  </Link>
                ) : item.type === "OWNER_REPORT" ? (
                  <button
                    type="button"
                    onClick={() => onSelectBooking?.(item.bookingId)}
                    className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-md font-headline text-xs font-bold uppercase tracking-wider bg-[#00fd93] text-[#00391d] hover:bg-[#00d67b] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    Report Outcome →
                  </button>
                ) : (
                  <Link
                    href={item.matchId ? `/matches/${item.matchId}` : "/"}
                    className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-md font-headline text-xs font-bold uppercase tracking-wider bg-[#ffb200] text-[#1f1400] hover:bg-[#d69500] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    Submit Score →
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {actionableItems.length > 6 && (
        <div className="mt-3 flex justify-end">
          <Link
            href="/requests"
            className="text-xs font-headline font-bold uppercase tracking-wider text-[#c3f400] hover:underline inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            View all {actionableItems.length} pending items in Requests →
          </Link>
        </div>
      )}
    </section>
  );
}
