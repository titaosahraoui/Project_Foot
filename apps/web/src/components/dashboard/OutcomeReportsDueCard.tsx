"use client";

import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { BookingTeamOutcomeType, OwnerOutcomeActionItem } from "@footconnect/shared";
import { api } from "@/lib/api";
import { formatAlgiersDateTime, formatAlgiersDeadline } from "@/lib/format-time";

interface OutcomeReportsDueCardProps {
  items: OwnerOutcomeActionItem[];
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

export function OutcomeReportsDueCard({
  items,
  isLoading,
  isError,
  error,
  onRetry,
  pitchIdFilter,
}: OutcomeReportsDueCardProps) {
  const queryClient = useQueryClient();

  const [activeReportBookingId, setActiveReportBookingId] = useState<string | null>(null);
  const [challengerOutcome, setChallengerOutcome] =
    useState<BookingTeamOutcomeType>("COMPLETED");
  const [opponentOutcome, setOpponentOutcome] =
    useState<BookingTeamOutcomeType>("COMPLETED");
  const [notes, setNotes] = useState("");
  const [confirmedPenalty, setConfirmedPenalty] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const filteredItems = pitchIdFilter
    ? items.filter((o) => o.pitchId === pitchIdFilter)
    : items;

  const hasNegativeOutcome =
    challengerOutcome === "NO_SHOW" ||
    challengerOutcome === "LATE_CANCELLATION" ||
    opponentOutcome === "NO_SHOW" ||
    opponentOutcome === "LATE_CANCELLATION";

  const handleSubmitOutcome = async (item: OwnerOutcomeActionItem) => {
    // If negative outcome selected and not yet acknowledged, prompt confirmation
    if (hasNegativeOutcome && !confirmedPenalty) {
      setConfirmedPenalty(true);
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    const idempotencyKey = generateIdempotencyKey();

    try {
      await api.reportBookingOutcome(
        item.bookingId,
        {
          outcomes: [
            { teamId: item.challengerTeamId, type: challengerOutcome },
            { teamId: item.opponentTeamId, type: opponentOutcome },
          ],
          notes: notes.trim() || undefined,
        },
        idempotencyKey,
      );

      setSubmitSuccess("Outcome report submitted! Team reliability records updated.");
      setActiveReportBookingId(null);
      setNotes("");
      setConfirmedPenalty(false);

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["owner-actions"] }),
        queryClient.invalidateQueries({ queryKey: ["owner-schedule-matches"] }),
      ]);
    } catch (err: unknown) {
      onRetry?.();
      void queryClient.invalidateQueries({ queryKey: ["owner-actions"] });
      setSubmitError(
        err instanceof Error ? err.message : "Failed to submit outcome report. Queue has been refreshed.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="outcome-reports-heading"
      className="layer-1 rounded-xl p-5 md:p-6 border border-white/5 transition-all"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/5">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#00fd93] uppercase tracking-wider">
              Verification Queue
            </span>
            {filteredItems.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-[#00fd93]/20 text-[#00fd93] border border-[#00fd93]/40">
                {filteredItems.length} DUE
              </span>
            )}
          </div>
          <h2
            id="outcome-reports-heading"
            className="font-headline text-xl md:text-2xl font-bold text-white mt-0.5 tracking-tight"
          >
            Outcome Reports Due
          </h2>
          <p className="text-xs text-[#c4c9ac] mt-0.5">
            Finished fixtures requiring arena operator confirmation of team attendance within 24h.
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
        <div className="py-8 flex flex-col gap-3" aria-busy="true" aria-label="Loading outcome reports">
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
              Failed to load outcome reports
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
            ✓
          </div>
          <h3 className="font-headline text-lg font-bold text-white">
            No Outcome Reports Due
          </h3>
          <p className="text-xs text-[#c4c9ac] max-w-sm mt-1">
            All finished matches on your pitches have verified attendance outcomes. When future matches conclude, outcome reports will appear here.
          </p>
        </div>
      )}

      {/* Item Rows */}
      {!isLoading && !isError && filteredItems.length > 0 && (
        <ul className="divide-y divide-white/5 mt-3" aria-label="Outcome reports due list">
          {filteredItems.map((item: OwnerOutcomeActionItem) => {
            const isEditing = activeReportBookingId === item.bookingId;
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
                        {item.challengerTeamName}
                      </span>
                      <span className="text-xs text-[#8e9379] font-mono font-bold">vs</span>
                      <span className="font-headline text-lg font-bold text-white tracking-wide">
                        {item.opponentTeamName}
                      </span>
                      <span className="text-xs font-mono px-2 py-0.5 rounded bg-white/5 text-[#c4c9ac]">
                        {item.status.replace(/_/g, " ")}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-[#c4c9ac]">
                      <span>🏟️ {item.pitchName}</span>
                      <span>•</span>
                      <span>Concluded: {formatAlgiersDateTime(item.endAt)}</span>
                    </div>

                    {/* Deadline in Africa/Algiers with non-color status text */}
                    <div className="mt-2 flex items-center gap-2">
                      <span className="text-[11px] font-mono text-[#8e9379]">
                        24h Reporting Deadline:
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded ${
                          deadlineMeta.isPast
                            ? "bg-[#ff5449]/20 text-[#ff5449] border border-[#ff5449]/30"
                            : deadlineMeta.isUrgent
                              ? "bg-[#ffb200]/20 text-[#ffb200] border border-[#ffb200]/30 animate-pulse"
                              : "bg-white/5 text-[#00fd93]"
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

                  <div className="self-start lg:self-center">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmedPenalty(false);
                        setActiveReportBookingId(isEditing ? null : item.bookingId);
                      }}
                      className="min-h-[44px] px-4 py-2.5 rounded-lg bg-[#00fd93] text-[#00391d] font-headline text-sm font-bold uppercase tracking-wider hover:bg-[#5affa2] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00fd93] flex items-center justify-center"
                    >
                      {isEditing ? "Close Form" : "Submit Outcome Report"}
                    </button>
                  </div>
                </div>

                {/* Inline Reporting Form */}
                {isEditing && (
                  <div className="mt-4 p-4 rounded-lg bg-[#111412] border border-white/10 flex flex-col gap-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Challenger Outcome */}
                      <div>
                        <label
                          htmlFor={`challenger-outcome-${item.id}`}
                          className="block text-xs font-semibold text-[#c4c9ac] mb-1.5"
                        >
                          {item.challengerTeamName} Attendance Status:
                        </label>
                        <select
                          id={`challenger-outcome-${item.id}`}
                          value={challengerOutcome}
                          onChange={(e) => {
                            setChallengerOutcome(e.target.value as BookingTeamOutcomeType);
                            setConfirmedPenalty(false);
                          }}
                          className="min-h-[44px] w-full bg-[#1d201e] border border-white/10 rounded-md px-3 py-2 text-xs font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00fd93]"
                        >
                          <option value="COMPLETED">COMPLETED (Attended & Played)</option>
                          <option value="NO_SHOW">NO_SHOW (Did Not Arrive)</option>
                          <option value="LATE_CANCELLATION">
                            LATE_CANCELLATION (&lt;24h notice)
                          </option>
                        </select>
                      </div>

                      {/* Opponent Outcome */}
                      <div>
                        <label
                          htmlFor={`opponent-outcome-${item.id}`}
                          className="block text-xs font-semibold text-[#c4c9ac] mb-1.5"
                        >
                          {item.opponentTeamName} Attendance Status:
                        </label>
                        <select
                          id={`opponent-outcome-${item.id}`}
                          value={opponentOutcome}
                          onChange={(e) => {
                            setOpponentOutcome(e.target.value as BookingTeamOutcomeType);
                            setConfirmedPenalty(false);
                          }}
                          className="min-h-[44px] w-full bg-[#1d201e] border border-white/10 rounded-md px-3 py-2 text-xs font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00fd93]"
                        >
                          <option value="COMPLETED">COMPLETED (Attended & Played)</option>
                          <option value="NO_SHOW">NO_SHOW (Did Not Arrive)</option>
                          <option value="LATE_CANCELLATION">
                            LATE_CANCELLATION (&lt;24h notice)
                          </option>
                        </select>
                      </div>
                    </div>

                    {/* Notes */}
                    <div>
                      <label
                        htmlFor={`notes-${item.id}`}
                        className="block text-xs font-semibold text-[#c4c9ac] mb-1"
                      >
                        Auditor Notes (Optional):
                      </label>
                      <input
                        id={`notes-${item.id}`}
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="e.g. Both teams arrived on time and completed 90 minutes."
                        className="min-h-[44px] w-full bg-[#1d201e] border border-white/10 rounded-md px-3 py-2 text-xs text-white placeholder-[#8e9379] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00fd93]"
                      />
                    </div>

                    {/* Destructive Warning Confirmation State for Reliability Penalties */}
                    {hasNegativeOutcome && (
                      <div
                        role="alert"
                        aria-live="polite"
                        className="p-3 rounded-lg bg-[#93000a]/20 border border-[#ff5449]/40 flex flex-col gap-1.5 text-xs"
                      >
                        <span className="font-bold text-[#ffb4ab]">
                          ⚠️ Attendance Penalty Warning
                        </span>
                        <span className="text-[#c4c9ac]">
                          Reporting NO_SHOW or LATE_CANCELLATION degrades team reliability and places accounts AT_RISK. Please verify your attendance notes before submitting.
                        </span>
                        {confirmedPenalty && (
                          <span className="text-[#00fd93] font-semibold mt-1">
                            ✓ Penalty verified. Click &apos;Confirm Outcome Report&apos; below to apply.
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-3 justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmedPenalty(false);
                          setActiveReportBookingId(null);
                        }}
                        className="min-h-[44px] px-4 py-2 rounded text-xs font-semibold text-[#c4c9ac] hover:text-white flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleSubmitOutcome(item)}
                        className={`min-h-[44px] px-5 py-2.5 rounded font-headline text-xs font-bold uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-2 flex items-center justify-center ${
                          hasNegativeOutcome && !confirmedPenalty
                            ? "bg-[#ff5449] text-white hover:bg-[#d9382f] focus-visible:ring-white"
                            : "bg-[#00fd93] text-[#00391d] hover:bg-[#5affa2] focus-visible:ring-[#00fd93]"
                        } disabled:opacity-50`}
                      >
                        {isSubmitting
                          ? "Submitting."
                          : hasNegativeOutcome && !confirmedPenalty
                            ? "Review & Confirm Penalty"
                            : "Confirm Outcome Report"}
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
