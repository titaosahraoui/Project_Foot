"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import type { OwnerScoreActionItem } from "@footconnect/shared";
import { api } from "@/lib/api";
import { formatAlgiersDateTime, formatAlgiersDeadline } from "@/lib/format-time";

interface ScoreSubmissionsDueCardProps {
  items: OwnerScoreActionItem[];
  isLoading: boolean;
  isError: boolean;
  error?: Error | null;
  onRetry: () => void;
  pitchIdFilter?: string | null;
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `key_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function ScoreSubmissionsDueCard({
  items,
  isLoading,
  isError,
  error,
  onRetry,
  pitchIdFilter,
}: ScoreSubmissionsDueCardProps) {
  const queryClient = useQueryClient();

  const [activeScoreMatchId, setActiveScoreMatchId] = useState<string | null>(null);
  const [homeScore, setHomeScore] = useState<number>(0);
  const [awayScore, setAwayScore] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const filteredItems = pitchIdFilter
    ? items.filter((s) => s.pitchId === pitchIdFilter)
    : items;

  const handleSubmitScore = async (matchId: string) => {
    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    const idempotencyKey = generateIdempotencyKey();

    try {
      await api.submitMatchResult(
        matchId,
        {
          homeScore: Number(homeScore),
          awayScore: Number(awayScore),
        },
        idempotencyKey,
      );

      setSubmitSuccess("Score submitted successfully! Consensus algorithm evaluating.");
      setActiveScoreMatchId(null);

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["owner-actions"] }),
        queryClient.invalidateQueries({ queryKey: ["owner-schedule-matches"] }),
      ]);
    } catch (err: unknown) {
      onRetry?.();
      void queryClient.invalidateQueries({ queryKey: ["owner-actions"] });
      setSubmitError(
        err instanceof Error ? err.message : "Failed to submit score. Queue has been refreshed.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="score-submissions-heading"
      className="layer-1 rounded-xl p-5 md:p-6 border border-white/5 transition-all"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/5">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#ffb200] uppercase tracking-wider">
              Consensus Queue
            </span>
            {filteredItems.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-[#ffb200]/20 text-[#ffb200] border border-[#ffb200]/40">
                {filteredItems.length} DUE
              </span>
            )}
          </div>
          <h2
            id="score-submissions-heading"
            className="font-headline text-xl md:text-2xl font-bold text-white mt-0.5 tracking-tight"
          >
            Score Submissions Due
          </h2>
          <p className="text-xs text-[#c4c9ac] mt-0.5">
            Confirmed played matches requiring official stadium score recording to establish consensus.
          </p>
        </div>
      </div>

      {/* Success/Error Alerts */}
      {submitSuccess && (
        <div
          role="status"
          aria-live="polite"
          className="my-3 p-3 rounded-lg bg-[#00fd93]/15 border border-[#00fd93]/30 text-xs font-semibold text-[#00fd93] flex items-center justify-between"
        >
          <span>✓ {submitSuccess}</span>
          <button
            type="button"
            onClick={() => setSubmitSuccess(null)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#00fd93] hover:text-white ml-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00fd93]"
            aria-label="Dismiss success message"
          >
            ✕
          </button>
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          aria-live="polite"
          className="my-3 p-3 rounded-lg bg-[#93000a]/20 border border-[#ffb4ab]/30 text-xs font-semibold text-[#ffb4ab] flex items-center justify-between"
        >
          <span>✕ {submitError}</span>
          <button
            type="button"
            onClick={() => setSubmitError(null)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#ffb4ab] hover:text-white ml-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffb4ab]"
            aria-label="Dismiss error message"
          >
            ✕
          </button>
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="py-8 flex flex-col gap-3" aria-busy="true" aria-label="Loading score submission requests">
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className="h-24 bg-white/5 rounded-lg animate-pulse border border-white/5"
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
              Failed to load score submission queue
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
          <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center text-2xl mb-3 text-[#ffb200]">
            ✓
          </div>
          <h3 className="font-headline text-lg font-bold text-white">
            No Score Submissions Due
          </h3>
          <p className="text-xs text-[#c4c9ac] max-w-sm mt-1">
            All finished matches on your pitches have operator score submissions recorded. New matches awaiting consensus will appear here automatically.
          </p>
        </div>
      )}

      {/* Item Rows */}
      {!isLoading && !isError && filteredItems.length > 0 && (
        <ul className="divide-y divide-white/5 mt-3" aria-label="Score submissions due list">
          {filteredItems.map((item: OwnerScoreActionItem) => {
            const isEditing = activeScoreMatchId === item.matchId;
            const deadlineMeta = formatAlgiersDeadline(item.deadline);

            return (
              <li
                key={item.id}
                className="py-4 px-2 hover:bg-white/[0.02] rounded-lg transition-colors"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-headline text-lg font-bold text-white tracking-wide">
                        {item.homeTeamName}
                      </span>
                      <span className="text-xs text-[#8e9379] font-mono font-bold">vs</span>
                      <span className="font-headline text-lg font-bold text-white tracking-wide">
                        {item.awayTeamName}
                      </span>
                      <span className="text-xs font-mono px-2 py-0.5 rounded bg-white/5 text-[#c4c9ac]">
                        FIXTURE CONCLUDED
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-[#c4c9ac]">
                      <span>🏟️ {item.pitchName}</span>
                      <span>•</span>
                      <span>Played: {formatAlgiersDateTime(item.endAt)}</span>
                    </div>

                    {/* Deadline in Africa/Algiers with non-color status text */}
                    <div className="mt-2 flex items-center gap-2">
                      <span className="text-[11px] font-mono text-[#8e9379]">
                        Submission Deadline:
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded ${
                          deadlineMeta.isPast
                            ? "bg-[#ff5449]/20 text-[#ff5449] border border-[#ff5449]/30"
                            : deadlineMeta.isUrgent
                              ? "bg-[#ffb200]/20 text-[#ffb200] border border-[#ffb200]/30 animate-pulse"
                              : "bg-white/5 text-[#ffb200]"
                        }`}
                      >
                        <span aria-hidden="true">⏱️</span>
                        <span className="font-bold">
                          {deadlineMeta.isPast
                            ? "[EXPIRED]"
                            : deadlineMeta.isUrgent
                              ? "[URGENT]"
                              : "[PENDING]"}
                        </span>
                        <span>{deadlineMeta.formatted} (Africa/Algiers)</span>
                        <span>•</span>
                        <strong>{deadlineMeta.relative}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start lg:self-center">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveScoreMatchId(isEditing ? null : item.matchId)
                      }
                      className="min-h-[44px] px-4 py-2.5 rounded-lg bg-[#ffb200] text-[#1f1400] font-headline text-sm font-bold uppercase tracking-wider hover:bg-[#ffc233] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffb200] flex items-center justify-center"
                    >
                      {isEditing ? "Close" : "Enter Match Score"}
                    </button>
                    <Link
                      href={`/matches/${item.matchId}`}
                      className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold text-[#8e9379] hover:text-white hover:bg-white/5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white flex items-center justify-center"
                    >
                      Match Center
                    </Link>
                  </div>
                </div>

                {/* Inline Score Form */}
                {isEditing && (
                  <div className="mt-4 p-4 rounded-lg bg-[#111412] border border-white/10 flex flex-col gap-4 max-w-lg">
                    <p className="text-xs text-[#c4c9ac]">
                      Submit the final score as verified by your stadium referee or ground staff.
                    </p>

                    <div className="grid grid-cols-2 gap-4 items-center">
                      <div>
                        <label
                          htmlFor={`home-score-${item.id}`}
                          className="block text-xs font-semibold text-white mb-1 truncate"
                        >
                          {item.homeTeamName} Goals
                        </label>
                        <input
                          id={`home-score-${item.id}`}
                          type="number"
                          min="0"
                          max="99"
                          value={homeScore}
                          onChange={(e) => setHomeScore(Math.max(0, parseInt(e.target.value) || 0))}
                          className="min-h-[44px] w-full bg-[#1d201e] border border-white/10 rounded-md px-3 py-2 font-mono text-xl text-center font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffb200]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`away-score-${item.id}`}
                          className="block text-xs font-semibold text-white mb-1 truncate"
                        >
                          {item.awayTeamName} Goals
                        </label>
                        <input
                          id={`away-score-${item.id}`}
                          type="number"
                          min="0"
                          max="99"
                          value={awayScore}
                          onChange={(e) => setAwayScore(Math.max(0, parseInt(e.target.value) || 0))}
                          className="min-h-[44px] w-full bg-[#1d201e] border border-white/10 rounded-md px-3 py-2 font-mono text-xl text-center font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffb200]"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-3 justify-end mt-2">
                      <button
                        type="button"
                        onClick={() => setActiveScoreMatchId(null)}
                        className="min-h-[44px] px-4 py-2 rounded text-xs font-semibold text-[#c4c9ac] hover:text-white flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleSubmitScore(item.matchId)}
                        className="min-h-[44px] px-5 py-2.5 rounded bg-[#ffb200] text-[#1f1400] font-headline text-xs font-bold uppercase tracking-wider hover:bg-[#ffc233] disabled:opacity-50 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffb200] flex items-center justify-center"
                      >
                        {isSubmitting ? "Submitting." : `Confirm Score: ${homeScore} - ${awayScore}`}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
