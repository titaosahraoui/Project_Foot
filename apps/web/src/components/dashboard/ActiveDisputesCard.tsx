"use client";

import React from "react";
import Link from "next/link";
import type { OwnerDisputeActionItem } from "@footconnect/shared";
import { formatAlgiersDateTime } from "@/lib/format-time";

interface ActiveDisputesCardProps {
  items: OwnerDisputeActionItem[];
  isLoading: boolean;
  isError: boolean;
  error?: Error | null;
  onRetry: () => void;
  pitchIdFilter?: string | null;
  isAdmin?: boolean;
}

export function ActiveDisputesCard({
  items,
  isLoading,
  isError,
  error,
  onRetry,
  pitchIdFilter,
  isAdmin = false,
}: ActiveDisputesCardProps) {
  const filteredItems = pitchIdFilter
    ? items.filter((d) => d.pitchId === pitchIdFilter)
    : items;

  return (
    <section
      aria-labelledby="active-disputes-heading"
      className="layer-1 rounded-xl p-5 md:p-6 border border-white/5 transition-all"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/5">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#ff5449] uppercase tracking-wider">
              Dispute Queue
            </span>
            {filteredItems.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-[#ff5449]/20 text-[#ff5449] border border-[#ff5449]/40">
                {filteredItems.length} ACTIVE
              </span>
            )}
          </div>
          <h2
            id="active-disputes-heading"
            className="font-headline text-xl md:text-2xl font-bold text-white mt-0.5 tracking-tight"
          >
            Active Disputes
          </h2>
          <p className="text-xs text-[#c4c9ac] mt-0.5">
            Contested booking outcomes or score consensus disputes currently pending resolution.
          </p>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="py-8 flex flex-col gap-3" aria-busy="true" aria-label="Loading disputes">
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
          aria-live="polite"
          className="py-6 px-4 my-4 rounded-lg bg-[#93000a]/20 border border-[#ffb4ab]/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left"
        >
          <div>
            <p className="text-sm font-semibold text-[#ffb4ab]">
              Failed to load active disputes
            </p>
            <p className="text-xs text-[#c4c9ac] mt-0.5">
              {error instanceof Error ? error.message : "Network error or API unreachable."}
            </p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[44px] px-5 py-2.5 rounded-lg text-xs font-headline font-bold uppercase tracking-wider bg-[#ffb4ab] text-[#690005] hover:bg-white transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white flex items-center justify-center"
          >
            Retry Request
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !isError && filteredItems.length === 0 && (
        <div className="py-10 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center text-2xl mb-3 text-[#00fd93]">
            ⚖️
          </div>
          <h3 className="font-headline text-lg font-bold text-white">
            No Active Disputes
          </h3>
          <p className="text-xs text-[#c4c9ac] max-w-sm mt-1">
            All match outcomes and score consensus records on your stadium pitches are in good standing without contested claims.
          </p>
        </div>
      )}

      {/* Dispute Rows */}
      {!isLoading && !isError && filteredItems.length > 0 && (
        <ul className="divide-y divide-white/5 mt-3" aria-label="Active disputes list">
          {filteredItems.map((dispute: OwnerDisputeActionItem) => {
            const isMatchDispute = dispute.disputeType === "MATCH_RESULT";

            return (
              <li
                key={dispute.id}
                className="py-4 px-2 hover:bg-white/[0.02] rounded-lg transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                        isMatchDispute
                          ? "bg-[#ffb200]/20 text-[#ffb200] border border-[#ffb200]/30"
                          : "bg-[#ff5449]/20 text-[#ff5449] border border-[#ff5449]/30"
                      }`}
                    >
                      {isMatchDispute ? "MATCH SCORE DISPUTE" : "OUTCOME ATTENDANCE DISPUTE"}
                    </span>
                    <span className="font-headline text-base font-bold text-white">
                      {dispute.teamName}
                    </span>
                  </div>

                  <p className="text-xs text-white font-medium mt-1">
                    &ldquo;{dispute.reason}&rdquo;
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-[#8e9379]">
                    <span>🏟️ {dispute.pitchName}</span>
                    <span>•</span>
                    <span>Filed: {formatAlgiersDateTime(dispute.createdAt)} (Africa/Algiers)</span>
                    <span>•</span>
                    <span className="text-[#ff5449] font-mono">STATUS: {dispute.status}</span>
                  </div>
                </div>

                <div className="self-start sm:self-center flex items-center gap-2">
                  {isAdmin ? (
                    <Link
                      href={isMatchDispute ? "/admin/match-disputes" : "/admin/disputes"}
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-white/10 hover:bg-[#c3f400] text-white hover:text-[#161e00] text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400] inline-flex items-center justify-center"
                    >
                      Resolve as Admin
                    </Link>
                  ) : (
                    <span className="text-xs text-[#8e9379] font-mono bg-white/5 px-3 py-1.5 rounded inline-flex items-center">
                      Under Review
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
