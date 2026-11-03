"use client";

import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { OwnerBookingActionItem } from "@footconnect/shared";
import { api } from "@/lib/api";
import { formatAlgiersDateTime, formatAlgiersDeadline } from "@/lib/format-time";
import { formatDzd } from "@/lib/format-money";
import { BookingDetailModal } from "@/components/bookings/BookingDetailModal";

interface PendingBookingsCardProps {
  items: OwnerBookingActionItem[];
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

export function PendingBookingsCard({
  items,
  isLoading,
  isError,
  error,
  onRetry,
  pitchIdFilter,
}: PendingBookingsCardProps) {
  const queryClient = useQueryClient();
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [confirmDeclineId, setConfirmDeclineId] = useState<string | null>(null);
  const [isProcessingId, setIsProcessingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const filteredItems = pitchIdFilter
    ? items.filter((b) => b.pitchId === pitchIdFilter)
    : items;

  const handleConfirm = async (bookingId: string) => {
    setIsProcessingId(bookingId);
    setActionError(null);
    setActionSuccess(null);

    const idempotencyKey = generateIdempotencyKey();

    try {
      await api.confirmBooking(bookingId, idempotencyKey);
      setActionSuccess("Booking confirmed! Match fixture is now scheduled.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["owner-actions"] }),
        queryClient.invalidateQueries({ queryKey: ["owner-schedule-matches"] }),
        queryClient.invalidateQueries({ queryKey: ["owner-bookings"] }),
      ]);
    } catch (err: unknown) {
      onRetry?.();
      void queryClient.invalidateQueries({ queryKey: ["owner-actions"] });
      setActionError(
        err instanceof Error ? err.message : "Failed to confirm booking. Queue has been refreshed.",
      );
    } finally {
      setIsProcessingId(null);
    }
  };

  const handleDecline = async (bookingId: string) => {
    setIsProcessingId(bookingId);
    setActionError(null);
    setActionSuccess(null);

    const idempotencyKey = generateIdempotencyKey();

    try {
      await api.declineBooking(bookingId, idempotencyKey, { reason: "Declined by arena owner" });
      setActionSuccess("Booking declined. Time slot released back to available inventory.");
      setConfirmDeclineId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["owner-actions"] }),
        queryClient.invalidateQueries({ queryKey: ["owner-schedule-matches"] }),
        queryClient.invalidateQueries({ queryKey: ["owner-bookings"] }),
      ]);
    } catch (err: unknown) {
      onRetry?.();
      void queryClient.invalidateQueries({ queryKey: ["owner-actions"] });
      setActionError(
        err instanceof Error ? err.message : "Failed to decline booking. Queue has been refreshed.",
      );
    } finally {
      setIsProcessingId(null);
    }
  };

  return (
    <section
      aria-labelledby="pending-bookings-heading"
      className="layer-1 rounded-xl p-5 md:p-6 border border-white/5 transition-all"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/5">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#c3f400] uppercase tracking-wider">
              Action Queue
            </span>
            {filteredItems.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-[#c3f400]/20 text-[#c3f400] border border-[#c3f400]/40">
                {filteredItems.length} PENDING
              </span>
            )}
          </div>
          <h2
            id="pending-bookings-heading"
            className="font-headline text-xl md:text-2xl font-bold text-white mt-0.5 tracking-tight"
          >
            Pending Booking Requests
          </h2>
          <p className="text-xs text-[#c4c9ac] mt-0.5">
            Confirmed challenges requiring arena manager acceptance before the response deadline.
          </p>
        </div>
      </div>

      {/* Action Banners */}
      {actionSuccess && (
        <div
          role="status"
          aria-live="polite"
          className="my-3 p-3 rounded-lg bg-[#00fd93]/15 border border-[#00fd93]/30 text-xs font-semibold text-[#00fd93] flex items-center justify-between"
        >
          <span>✓ {actionSuccess}</span>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#00fd93] hover:text-white ml-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00fd93]"
            aria-label="Dismiss success message"
          >
            ✕
          </button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          aria-live="polite"
          className="my-3 p-3 rounded-lg bg-[#93000a]/20 border border-[#ffb4ab]/30 text-xs font-semibold text-[#ffb4ab] flex items-center justify-between"
        >
          <span>✕ {actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#ffb4ab] hover:text-white ml-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffb4ab]"
            aria-label="Dismiss error message"
          >
            ✕
          </button>
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="py-8 flex flex-col gap-3" aria-busy="true" aria-label="Loading booking requests">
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
              Failed to load pending booking requests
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
          <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center text-2xl mb-3 text-[#8e9379]">
            ✓
          </div>
          <h3 className="font-headline text-lg font-bold text-white">
            No Pending Booking Requests
          </h3>
          <p className="text-xs text-[#c4c9ac] max-w-sm mt-1">
            All reservation requests for your pitches have been addressed. New player challenges will appear here with automated countdown deadlines.
          </p>
        </div>
      )}

      {/* Item Rows */}
      {!isLoading && !isError && filteredItems.length > 0 && (
        <ul className="divide-y divide-white/5 mt-3" aria-label="Pending booking requests list">
          {filteredItems.map((item: OwnerBookingActionItem) => {
            const isActing = isProcessingId === item.id;
            const isConfirmingDecline = confirmDeclineId === item.id;
            const deadlineMeta = formatAlgiersDeadline(item.deadline);

            return (
              <li
                key={item.id}
                className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/[0.02] px-2 rounded-lg transition-colors"
              >
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-headline text-lg font-bold text-white tracking-wide">
                      {item.challengerTeamName}
                    </span>
                    <span className="text-xs text-[#8e9379] font-mono font-bold">vs</span>
                    <span className="font-headline text-lg font-bold text-white tracking-wide">
                      {item.opponentTeamName}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-[#c4c9ac]">
                    <span>🏟️ {item.pitchName}</span>
                    <span>•</span>
                    <span>
                      📅 {formatAlgiersDateTime(item.startAt)} – {formatAlgiersDateTime(item.endAt)}
                    </span>
                    <span>•</span>
                    <span className="font-mono text-[#00fd93] font-semibold">
                      {formatDzd(item.priceAmountMinor)}
                    </span>
                  </div>

                  {/* Deadline Info (Africa/Algiers) with non-color status text */}
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-[11px] font-mono text-[#8e9379]">
                      Response Deadline:
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded ${
                        deadlineMeta.isPast
                          ? "bg-[#ff5449]/20 text-[#ff5449] border border-[#ff5449]/30"
                          : deadlineMeta.isUrgent
                            ? "bg-[#ffb200]/20 text-[#ffb200] border border-[#ffb200]/30 animate-pulse"
                            : "bg-white/5 text-[#c4c9ac]"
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

                {/* Actions & Destructive Confirmation State */}
                <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
                  {isConfirmingDecline ? (
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 p-2.5 rounded-lg bg-[#93000a]/20 border border-[#ff5449]/40">
                      <span className="text-xs font-semibold text-[#ffb4ab]">
                        Decline booking and release slot?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isActing}
                          onClick={() => handleDecline(item.id)}
                          className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#ff5449] text-white font-headline text-xs font-bold uppercase tracking-wider hover:bg-[#d9382f] disabled:opacity-50 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white flex items-center justify-center"
                        >
                          {isActing ? "Declining." : "Yes, Decline"}
                        </button>
                        <button
                          type="button"
                          disabled={isActing}
                          onClick={() => setConfirmDeclineId(null)}
                          className="min-h-[44px] px-3 py-2 rounded-lg bg-white/10 text-[#c4c9ac] hover:text-white text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white flex items-center justify-center"
                        >
                          Keep
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isActing}
                        onClick={() => handleConfirm(item.id)}
                        className="min-h-[44px] px-4 py-2.5 rounded-lg bg-[#c3f400] text-[#161e00] font-headline text-sm font-bold uppercase tracking-wider hover:bg-[#abd600] disabled:opacity-50 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400] flex items-center justify-center"
                      >
                        {isActing ? "Confirming." : "Accept & Confirm"}
                      </button>
                      <button
                        type="button"
                        disabled={isActing}
                        onClick={() => setConfirmDeclineId(item.id)}
                        className="min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white/5 hover:bg-[#ff5449]/20 text-[#c4c9ac] hover:text-[#ff5449] border border-white/10 font-headline text-sm font-semibold tracking-wide disabled:opacity-50 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5449] flex items-center justify-center"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedBookingId(item.id)}
                        className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold text-[#8e9379] hover:text-white hover:bg-white/5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400] flex items-center justify-center"
                      >
                        Details
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {selectedBookingId && (
        <BookingDetailModal
          bookingId={selectedBookingId}
          isOpen={!!selectedBookingId}
          onClose={() => setSelectedBookingId(null)}
          onConfirm={handleConfirm}
          onDecline={handleDecline}
          isProcessing={isProcessingId === selectedBookingId}
        />
      )}
    </section>
  );
}
