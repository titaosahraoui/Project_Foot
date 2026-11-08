"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { BookingDetailDto, BookingDto, ViewerActionQueueResponse } from "@footconnect/shared";
import { api, isStateConflict } from "@/lib/api";
import { useCommandKeys } from "@/lib/idempotency";
import { formatAlgiersDateTime, formatAlgiersTime } from "@/lib/format-time";
import { formatDzd } from "@/lib/format-money";
import { getFormatBadge } from "@/lib/format-pitch";
import { invalidateOwnerBookingQueries } from "@/lib/booking-queries";
import { TeamReliabilityBadge } from "@/components/common/TeamReliabilityBadge";
import { BookingDetailModal } from "./BookingDetailModal";

export function PendingBookingsQueue() {
  const queryClient = useQueryClient();
  const [selectedBooking, setSelectedBooking] = useState<BookingDetailDto | BookingDto | null>(null);
  const [openDeclineInModal, setOpenDeclineInModal] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const { keyFor, settle } = useCommandKeys();

  // Every Booking awaiting the owner's confirmation
  const { data: bookingsData, isLoading, refetch } = useQuery({
    queryKey: ["owner-bookings", "PENDING_OWNER_CONFIRMATION"],
    queryFn: () =>
      api.getOwnerBookings({
        status: "PENDING_OWNER_CONFIRMATION",
        page: 1,
        pageSize: 50,
      }),
  });

  // The count comes from the action queue, same as the navigation badge (spec #12)
  const { data: actionQueue } = useQuery<ViewerActionQueueResponse>({
    queryKey: ["viewer-action-queue"],
    queryFn: () => api.getViewerActionQueue(),
  });
  const pendingCount = actionQueue?.ownerConfirmationsPending?.length ?? 0;

  const handleConfirm = async (bookingId: string) => {
    setIsProcessing(true);
    setActionError(null);
    setActionSuccess(null);
    const command = `confirm:${bookingId}`;

    try {
      await api.confirmBooking(bookingId, keyFor(command));
      settle(command);
      setActionSuccess("Booking confirmed! Match has been scheduled.");
      await invalidateOwnerBookingQueries(queryClient, { bookingId });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to confirm booking.";
      if (isStateConflict(err)) {
        settle(command);
        setActionError(
          "This booking request has expired or was cancelled meanwhile. The requests queue has been updated.",
        );
        await invalidateOwnerBookingQueries(queryClient, { bookingId });
      } else {
        setActionError(message);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDecline = async (bookingId: string, reason: string) => {
    setIsProcessing(true);
    setActionError(null);
    setActionSuccess(null);
    const command = `decline:${bookingId}`;

    try {
      await api.declineBooking(bookingId, keyFor(command), { reason });
      settle(command);
      setActionSuccess("Booking declined. Slot returned to available inventory.");
      await invalidateOwnerBookingQueries(queryClient, { bookingId });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to decline booking.";
      if (isStateConflict(err)) {
        settle(command);
        setActionError(
          "This booking request has expired or was cancelled meanwhile. The requests queue has been updated.",
        );
        await invalidateOwnerBookingQueries(queryClient, { bookingId });
      } else {
        setActionError(message);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const rawItems = (bookingsData?.items ?? []) as (BookingDetailDto | BookingDto)[];

  // Most urgent deadline first
  const items = [...rawItems].sort(
    (a, b) =>
      new Date(a.ownerResponseDeadline).getTime() - new Date(b.ownerResponseDeadline).getTime(),
  );

  return (
    <div className="layer-1 rounded-xl p-6 border border-white/5 space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-white/5 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-brand uppercase tracking-wider">
              BOOKING QUEUE
            </span>
            {pendingCount > 0 && (
              <span className="bg-brand text-on-brand font-mono text-[11px] font-bold px-2 py-0.5 rounded-full">
                {pendingCount} PENDING
              </span>
            )}
          </div>
          <h3 className="font-headline text-2xl font-bold text-white mt-1">
            PITCH BOOKING REQUESTS
          </h3>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Review incoming match challenge requests ordered by confirmation deadline.
          </p>
        </div>
      </div>

      {/* Action Notifications */}
      {actionSuccess && (
        <div
          role="status"
          className="p-3 bg-success/10 border border-success/30 rounded-lg text-xs text-success flex items-center justify-between"
        >
          <span>✓ {actionSuccess}</span>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            className="text-success hover:underline p-1"
          >
            ✕
          </button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="p-3 bg-alert/10 border border-alert/30 rounded-lg text-xs text-error flex items-center justify-between"
        >
          <span>⚠️ {actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-error hover:underline p-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* Queue Content */}
      {isLoading ? (
        <div className="py-12 flex flex-col items-center justify-center text-center">
          <div className="w-6 h-6 border-2 border-brand border-t-transparent rounded-full animate-spin mb-3" />
          <span className="text-xs text-outline font-mono">Loading booking requests…</span>
        </div>
      ) : items.length === 0 ? (
        <div className="py-12 border border-dashed border-white/10 rounded-xl flex flex-col items-center justify-center text-center p-6">
          <span className="text-3xl mb-2">🏟️</span>
          <h4 className="font-headline text-lg font-bold text-white">
            No Pending Booking Requests
          </h4>
          <p className="text-xs text-on-surface-variant max-w-sm mt-1">
            All caught up! When team captains request a pitch slot for a match challenge, their requests will appear here sorted by response deadline.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((booking) => {
            const isPending = booking.status === "PENDING_OWNER_CONFIRMATION";
            const deadline = new Date(booking.ownerResponseDeadline);
            const now = new Date();
            const diffMs = deadline.getTime() - now.getTime();
            const diffMins = Math.floor(diffMs / (1000 * 60));
            const diffHours = Math.floor(diffMins / 60);
            const remainingMins = diffMins % 60;
            const isExpired = diffMs <= 0;

            const detail = "pitch" in booking ? (booking as BookingDetailDto) : null;
            const pitchName = detail?.pitch?.name ?? "Pitch";
            const pitchSurface = detail?.pitch?.surface?.replace(/_/g, " ");
            const challengerName = detail?.challengerTeam?.name ?? "Challenger Team";
            const opponentName = detail?.opponentTeam?.name ?? "Opponent Team";
            const formatLabel = getFormatBadge(booking.format);

            // Permission checks strictly from API
            const canConfirm = Boolean(detail?.viewerPermissions?.canConfirm);
            const canDecline = Boolean(detail?.viewerPermissions?.canDecline);

            return (
              <div
                key={booking.id}
                className="bg-surface-tile border border-white/5 hover:border-white/15 rounded-xl p-4 sm:p-5 flex flex-col gap-4 transition-all"
              >
                {/* Top Bar: Pitch, Deadline, and Status */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-headline text-lg font-bold text-white">
                      {pitchName}
                    </span>
                    {pitchSurface && (
                      <span className="text-[10px] font-mono text-outline bg-white/5 px-2 py-0.5 rounded">
                        {pitchSurface}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {isPending ? (
                      <span
                        className={`text-xs font-mono font-bold px-2.5 py-1 rounded-full ${
                          isExpired
                            ? "bg-alert/20 text-alert border border-alert/30"
                            : diffHours < 3
                              ? "bg-warning/20 text-warning border border-warning/30 animate-pulse"
                              : "bg-brand/20 text-brand border border-brand/30"
                        }`}
                      >
                        ⏱{" "}
                        {isExpired
                          ? "Deadline Expired"
                          : diffHours < 2
                            ? `${diffHours > 0 ? `${diffHours}h ` : ""}${remainingMins}m left to respond`
                            : `${diffHours}h left to respond`}
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                          booking.status === "CONFIRMED"
                            ? "bg-success/20 text-success"
                            : "bg-white/10 text-on-surface-variant"
                        }`}
                      >
                        {booking.status.replace(/_/g, " ")}
                      </span>
                    )}
                  </div>
                </div>

                {/* Middle: Teams & Reliability */}
                <div className="bg-surface p-3.5 rounded-lg border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Challenger Team */}
                  <div className="flex-1 flex items-center gap-2">
                    <span className="font-headline font-bold text-white text-sm sm:text-base">
                      {challengerName}
                    </span>
                    <TeamReliabilityBadge teamId={booking.challengerTeamId} />
                  </div>

                  <span className="text-xs font-mono text-outline px-2 text-center">VS</span>

                  {/* Opponent Team */}
                  <div className="flex-1 flex items-center sm:justify-end gap-2">
                    <span className="font-headline font-bold text-white text-sm sm:text-base">
                      {opponentName}
                    </span>
                    <TeamReliabilityBadge teamId={booking.opponentTeamId} />
                  </div>
                </div>

                {/* Slot, Game Option & Price tags */}
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                  <div className="flex flex-wrap items-center gap-3 text-on-surface-variant">
                    <span className="text-white font-semibold">
                      📅 {formatAlgiersDateTime(booking.startAt).split(",")[0]} · ⏰{" "}
                      {formatAlgiersTime(booking.startAt)} – {formatAlgiersTime(booking.endAt)}
                    </span>
                    <span className="text-outline">·</span>
                    <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-on-surface-variant">
                      Format: <strong className="text-white">{formatLabel}</strong>
                    </span>
                    {booking.durationMinutes && (
                      <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-on-surface-variant">
                        Duration: <strong className="text-white">{booking.durationMinutes} min</strong>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-outline">Total:</span>
                    <span className="text-brand font-sans font-bold text-base">
                      {formatDzd(booking.priceAmountMinor)}
                    </span>
                    <span className="text-[10px] font-mono text-success bg-success/10 px-1.5 py-0.5 rounded">
                      Pay at Pitch
                    </span>
                  </div>
                </div>

                {/* Bottom Actions Bar: All actions open the shared BookingDetailModal */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/5">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenDeclineInModal(false);
                      setSelectedBooking(booking);
                    }}
                    className="min-h-[44px] px-3.5 py-2 rounded-lg border border-white/10 hover:border-white/25 text-xs font-headline font-semibold text-on-surface-variant hover:text-white transition-all flex items-center gap-1.5"
                  >
                    <span>🔍</span>
                    <span>Review Request Details</span>
                  </button>

                  {isPending && (canConfirm || canDecline) && (
                    <div className="flex items-center gap-2">
                      {canDecline && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenDeclineInModal(true);
                            setSelectedBooking(booking);
                          }}
                          disabled={isProcessing}
                          className="min-h-[44px] px-4 py-2 rounded-lg border border-alert/40 hover:bg-alert/10 text-error text-xs font-headline font-bold uppercase tracking-wider transition-all disabled:opacity-50"
                        >
                          Decline
                        </button>
                      )}
                      {canConfirm && (
                        <button
                          type="button"
                          onClick={() => handleConfirm(booking.id)}
                          disabled={isProcessing || isExpired}
                          className="min-h-[44px] px-5 py-2 rounded-lg bg-brand hover:bg-brand-press text-on-brand text-xs font-headline font-bold uppercase tracking-wider shadow-[0_0_12px_rgba(195,244,0,0.25)] transition-all disabled:opacity-40"
                        >
                          {isProcessing ? "Confirming…" : "Confirm"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Shared Booking Detail Modal */}
      {selectedBooking && (
        <BookingDetailModal
          bookingId={selectedBooking.id}
          initialBooking={selectedBooking}
          isOpen={!!selectedBooking}
          initialDeclineOpen={openDeclineInModal}
          onClose={() => {
            setSelectedBooking(null);
            setOpenDeclineInModal(false);
            void refetch();
          }}
          onConfirm={handleConfirm}
          onDecline={handleDecline}
          isProcessing={isProcessing}
        />
      )}
    </div>
  );
}
