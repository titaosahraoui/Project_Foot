"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { BookingDetailDto, BookingDto, BookingStatus } from "@footconnect/shared";
import { api } from "@/lib/api";
import { generateIdempotencyKey } from "@/lib/idempotency";
import { formatAlgiersDateTime, formatAlgiersTime } from "@/lib/format-time";
import { formatDzd } from "@/lib/format-money";
import { getFormatBadge } from "@/lib/format-pitch";
import { invalidateOwnerBookingQueries } from "@/lib/booking-queries";
import { TeamReliabilityBadge } from "@/components/common/TeamReliabilityBadge";
import { BookingDetailModal } from "./BookingDetailModal";

export function PendingBookingsQueue() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"PENDING" | "CONFIRMED" | "ALL">("PENDING");
  const [selectedBooking, setSelectedBooking] = useState<BookingDetailDto | BookingDto | null>(null);
  const [openDeclineInModal, setOpenDeclineInModal] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Fetch bookings for the owner
  const { data: bookingsData, isLoading, refetch } = useQuery({
    queryKey: ["owner-bookings", activeTab],
    queryFn: () => {
      const statusParam =
        activeTab === "PENDING"
          ? ("PENDING_OWNER_CONFIRMATION" as BookingStatus)
          : activeTab === "CONFIRMED"
            ? ("CONFIRMED" as BookingStatus)
            : undefined;

      return api.getOwnerBookings({
        status: statusParam,
        page: 1,
        pageSize: 50,
      });
    },
    refetchInterval: 15000,
  });

  // Query pending count specifically for badge
  const { data: pendingData } = useQuery({
    queryKey: ["owner-pending-count"],
    queryFn: () =>
      api.getOwnerBookings({
        status: "PENDING_OWNER_CONFIRMATION" as BookingStatus,
        page: 1,
        pageSize: 1,
      }),
    refetchInterval: 15000,
  });

  const pendingCount = pendingData?.total ?? 0;

  const handleConfirm = async (bookingId: string) => {
    setIsProcessing(true);
    setActionError(null);
    setActionSuccess(null);

    const idempotencyKey = generateIdempotencyKey();

    try {
      await api.confirmBooking(bookingId, idempotencyKey);
      setActionSuccess("Booking confirmed! Match has been scheduled.");
      await invalidateOwnerBookingQueries(queryClient, { bookingId });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to confirm booking.";
      if (/expired|cancelled|conflict|409/i.test(message)) {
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

  const handleDecline = async (bookingId: string, reason?: string) => {
    setIsProcessing(true);
    setActionError(null);
    setActionSuccess(null);

    const idempotencyKey = generateIdempotencyKey();

    try {
      await api.declineBooking(bookingId, idempotencyKey, {
        reason: reason?.trim() || undefined,
      });
      setActionSuccess("Booking declined. Slot returned to available inventory.");
      await invalidateOwnerBookingQueries(queryClient, { bookingId });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to decline booking.";
      if (/expired|cancelled|conflict|409/i.test(message)) {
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

  // Requests page sorted by deadline: most urgent deadline first
  const items =
    activeTab === "PENDING"
      ? [...rawItems].sort((a, b) => {
          const deadlineA = new Date(a.ownerResponseDeadline).getTime();
          const deadlineB = new Date(b.ownerResponseDeadline).getTime();
          return deadlineA - deadlineB;
        })
      : rawItems;

  return (
    <div className="layer-1 rounded-xl p-6 border border-white/5 space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-white/5 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#c3f400] uppercase tracking-wider">
              BOOKING QUEUE
            </span>
            {pendingCount > 0 && (
              <span className="bg-[#c3f400] text-[#161e00] font-mono text-[11px] font-bold px-2 py-0.5 rounded-full">
                {pendingCount} PENDING
              </span>
            )}
          </div>
          <h3 className="font-headline text-2xl font-bold text-white mt-1">
            PITCH BOOKING REQUESTS
          </h3>
          <p className="text-xs text-[#c4c9ac] mt-0.5">
            Review incoming match challenge requests ordered by confirmation deadline.
          </p>
        </div>

        {/* Tab Selector */}
        <div className="flex items-center gap-1.5 bg-[#141815] p-1 rounded-lg border border-white/5 text-xs font-headline font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab("PENDING")}
            className={`min-h-[44px] px-3 py-1.5 rounded-md transition-all ${
              activeTab === "PENDING"
                ? "bg-[#272b29] text-[#c3f400] shadow-sm"
                : "text-[#c4c9ac] hover:text-white"
            }`}
          >
            Pending {pendingCount > 0 ? `(${pendingCount})` : ""}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("CONFIRMED")}
            className={`min-h-[44px] px-3 py-1.5 rounded-md transition-all ${
              activeTab === "CONFIRMED"
                ? "bg-[#272b29] text-[#00fd93] shadow-sm"
                : "text-[#c4c9ac] hover:text-white"
            }`}
          >
            Confirmed
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("ALL")}
            className={`min-h-[44px] px-3 py-1.5 rounded-md transition-all ${
              activeTab === "ALL"
                ? "bg-[#272b29] text-white shadow-sm"
                : "text-[#c4c9ac] hover:text-white"
            }`}
          >
            All History
          </button>
        </div>
      </div>

      {/* Action Notifications */}
      {actionSuccess && (
        <div
          role="status"
          className="p-3 bg-[#00fd93]/10 border border-[#00fd93]/30 rounded-lg text-xs text-[#00fd93] flex items-center justify-between"
        >
          <span>✓ {actionSuccess}</span>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            className="text-[#00fd93] hover:underline p-1"
          >
            ✕
          </button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="p-3 bg-[#ff5449]/10 border border-[#ff5449]/30 rounded-lg text-xs text-[#ffb4ab] flex items-center justify-between"
        >
          <span>⚠️ {actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-[#ffb4ab] hover:underline p-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* Queue Content */}
      {isLoading ? (
        <div className="py-12 flex flex-col items-center justify-center text-center">
          <div className="w-6 h-6 border-2 border-[#c3f400] border-t-transparent rounded-full animate-spin mb-3" />
          <span className="text-xs text-[#8e9379] font-mono">Loading booking requests…</span>
        </div>
      ) : items.length === 0 ? (
        <div className="py-12 border border-dashed border-white/10 rounded-xl flex flex-col items-center justify-center text-center p-6">
          <span className="text-3xl mb-2">🏟️</span>
          <h4 className="font-headline text-lg font-bold text-white">
            {activeTab === "PENDING"
              ? "No Pending Booking Requests"
              : activeTab === "CONFIRMED"
                ? "No Confirmed Bookings Yet"
                : "No Booking History"}
          </h4>
          <p className="text-xs text-[#c4c9ac] max-w-sm mt-1">
            {activeTab === "PENDING"
              ? "All caught up! When team captains request a pitch slot for a match challenge, their requests will appear here sorted by response deadline."
              : "Confirmed bookings and completed matches will appear in this log."}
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
            const durationLabel = booking.durationMinutes
              ? `${booking.durationMinutes} min`
              : "90 min";

            // Permission checks strictly from API
            const canConfirm = Boolean(detail?.viewerPermissions?.canConfirm && !isExpired);
            const canDecline = Boolean(detail?.viewerPermissions?.canDecline && !isExpired);

            return (
              <div
                key={booking.id}
                className="bg-[#141815] border border-white/5 hover:border-white/15 rounded-xl p-4 sm:p-5 flex flex-col gap-4 transition-all"
              >
                {/* Top Bar: Pitch, Deadline, and Status */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-headline text-lg font-bold text-white">
                      {pitchName}
                    </span>
                    {pitchSurface && (
                      <span className="text-[10px] font-mono text-[#8e9379] bg-white/5 px-2 py-0.5 rounded">
                        {pitchSurface}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {isPending ? (
                      <span
                        className={`text-xs font-mono font-bold px-2.5 py-1 rounded-full ${
                          isExpired
                            ? "bg-[#ff5449]/20 text-[#ff5449] border border-[#ff5449]/30"
                            : diffHours < 3
                              ? "bg-[#ffb200]/20 text-[#ffb200] border border-[#ffb200]/30 animate-pulse"
                              : "bg-[#c3f400]/20 text-[#c3f400] border border-[#c3f400]/30"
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
                            ? "bg-[#00fd93]/20 text-[#00fd93]"
                            : "bg-white/10 text-[#c4c9ac]"
                        }`}
                      >
                        {booking.status.replace(/_/g, " ")}
                      </span>
                    )}
                  </div>
                </div>

                {/* Middle: Teams & Reliability */}
                <div className="bg-[#111412] p-3.5 rounded-lg border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Challenger Team */}
                  <div className="flex-1 flex items-center gap-2">
                    <span className="font-headline font-bold text-white text-sm sm:text-base">
                      {challengerName}
                    </span>
                    <TeamReliabilityBadge teamId={booking.challengerTeamId} />
                  </div>

                  <span className="text-xs font-mono text-[#8e9379] px-2 text-center">VS</span>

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
                  <div className="flex flex-wrap items-center gap-3 text-[#c4c9ac]">
                    <span className="text-white font-semibold">
                      📅 {formatAlgiersDateTime(booking.startAt).split(",")[0]} · ⏰{" "}
                      {formatAlgiersTime(booking.startAt)} – {formatAlgiersTime(booking.endAt)}
                    </span>
                    <span className="text-[#8e9379]">·</span>
                    <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[#c4c9ac]">
                      Format: <strong className="text-white">{formatLabel}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[#c4c9ac]">
                      Duration: <strong className="text-white">{durationLabel}</strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#8e9379]">Total:</span>
                    <span className="text-[#c3f400] font-sans font-bold text-base">
                      {formatDzd(booking.priceAmountMinor)}
                    </span>
                    <span className="text-[10px] font-mono text-[#00fd93] bg-[#00fd93]/10 px-1.5 py-0.5 rounded">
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
                    className="min-h-[44px] px-3.5 py-2 rounded-lg border border-white/10 hover:border-white/25 text-xs font-headline font-semibold text-[#c4c9ac] hover:text-white transition-all flex items-center gap-1.5"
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
                          className="min-h-[44px] px-4 py-2 rounded-lg border border-[#ff5449]/40 hover:bg-[#ff5449]/10 text-[#ffb4ab] text-xs font-headline font-bold uppercase tracking-wider transition-all disabled:opacity-50"
                        >
                          Decline
                        </button>
                      )}
                      {canConfirm && (
                        <button
                          type="button"
                          onClick={() => handleConfirm(booking.id)}
                          disabled={isProcessing || isExpired}
                          className="min-h-[44px] px-5 py-2 rounded-lg bg-[#c3f400] hover:bg-[#abd600] text-[#161e00] text-xs font-headline font-bold uppercase tracking-wider shadow-[0_0_12px_rgba(195,244,0,0.25)] transition-all disabled:opacity-40"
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
