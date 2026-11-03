"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { BookingDetailDto, BookingDto } from "@footconnect/shared";
import { api } from "@/lib/api";
import { formatAlgiersDateTime, formatAlgiersTime } from "@/lib/format-time";
import { formatDzd } from "@/lib/format-money";
import { BookingOutcomeSection } from "./BookingOutcomeSection";

interface BookingDetailModalProps {
  bookingId: string;
  initialBooking?: BookingDto | BookingDetailDto;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (bookingId: string) => Promise<void>;
  onDecline: (bookingId: string, reason?: string) => Promise<void>;
  isProcessing: boolean;
}

export function BookingDetailModal({
  bookingId,
  initialBooking,
  isOpen,
  onClose,
  onConfirm,
  onDecline,
  isProcessing,
}: BookingDetailModalProps) {
  const [showDeclineConfirm, setShowDeclineConfirm] = useState(false);
  const [declineReason, setDeclineReason] = useState("");

  // Query full booking detail including condition comparison, pitch, and teams
  const { data: detailData } = useQuery<BookingDetailDto>({
    queryKey: ["booking-detail", bookingId],
    queryFn: () => api.getBooking(bookingId),
    enabled: isOpen && !!bookingId,
  });

  const booking = detailData ?? (initialBooking as BookingDetailDto | undefined);

  if (!isOpen || !booking) return null;

  const isPending = booking.status === "PENDING_OWNER_CONFIRMATION";
  const deadline = new Date(booking.ownerResponseDeadline);
  const now = new Date();
  const diffHours = (deadline.getTime() - now.getTime()) / (1000 * 60 * 60);
  const isExpired = diffHours <= 0;

  const handleDeclineSubmit = async () => {
    await onDecline(booking.id, declineReason.trim() || undefined);
    setShowDeclineConfirm(false);
    onClose();
  };

  const handleConfirmSubmit = async () => {
    await onConfirm(booking.id);
    onClose();
  };

  const comparison = booking.comparison ?? booking.acceptedConditions;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
    >
      <div className="bg-[#111412] border border-white/10 rounded-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-[0_10px_35px_rgba(0,0,0,0.8)]">
        {/* Modal Header */}
        <div className="p-6 border-b border-white/10 flex items-center justify-between bg-[#151916]">
          <div>
            <span className="font-mono text-xs text-[#8e9379] uppercase tracking-wider">
              Booking Details & Verification
            </span>
            <h2 id="booking-modal-title" className="font-headline text-2xl font-bold text-white mt-0.5">
              {booking.pitch?.name ?? "Pitch Reservation"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            aria-label="Close dialog"
            className="min-w-[44px] min-h-[44px] rounded-lg bg-white/5 hover:bg-white/10 text-[#c4c9ac] hover:text-white flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Status & Deadline Banner with Non-Color Text Cue */}
          <div
            className={`p-4 rounded-xl border flex items-center justify-between ${
              booking.status === "CONFIRMED"
                ? "bg-[#00fd93]/10 border-[#00fd93]/30 text-[#00fd93]"
                : isPending
                  ? "bg-[#c3f400]/10 border-[#c3f400]/30 text-[#c3f400]"
                  : "bg-[#ff5449]/10 border-[#ff5449]/30 text-[#ffb4ab]"
            }`}
          >
            <div>
              <span className="text-xs font-mono font-semibold uppercase tracking-wider block">
                CURRENT STATUS: [{booking.status.replace(/_/g, " ")}]
              </span>
              <span className="font-headline text-lg font-bold block mt-0.5">
                {booking.status.replace(/_/g, " ")}
              </span>
            </div>
            {isPending && (
              <div className="text-right">
                <span className="text-xs font-mono text-[#8e9379] block">Response Due</span>
                <span className={`text-xs font-mono font-bold block ${isExpired ? "text-[#ff5449]" : "text-[#c3f400]"}`}>
                  {isExpired ? "[EXPIRED] Passed" : formatAlgiersTime(booking.ownerResponseDeadline)}
                </span>
              </div>
            )}
          </div>

          {/* Teams Header */}
          <div className="flex items-center justify-between p-4 bg-[#191c1a] rounded-xl border border-white/5">
            <div className="flex-1">
              <span className="text-xs text-[#8e9379] font-mono block">Challenger</span>
              <span className="font-headline text-lg font-bold text-white block">
                {booking.challengerTeam?.name ?? "Team 1"}
              </span>
            </div>
            <div className="px-3 font-mono text-xs text-[#c3f400] font-bold">VS</div>
            <div className="flex-1 text-right">
              <span className="text-xs text-[#8e9379] font-mono block">Opponent</span>
              <span className="font-headline text-lg font-bold text-white block">
                {booking.opponentTeam?.name ?? "Team 2"}
              </span>
            </div>
          </div>

          {/* Match & Pitch Details Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-[#191c1a] rounded-xl border border-white/5">
              <span className="text-xs text-[#8e9379] font-mono block">Time Slot</span>
              <span className="text-xs font-semibold text-white block mt-1">
                {formatAlgiersDateTime(booking.startAt)}
              </span>
              <span className="text-[11px] text-[#c4c9ac] block">
                Duration: 90 mins
              </span>
            </div>

            <div className="p-3 bg-[#191c1a] rounded-xl border border-white/5">
              <span className="text-xs text-[#8e9379] font-mono block">Venue & Price</span>
              <span className="text-xs font-semibold text-white block mt-1 truncate">
                {booking.pitch?.name}
              </span>
              <span className="text-xs font-mono text-[#00fd93] font-bold block">
                {formatDzd(booking.priceAmountMinor)}
              </span>
            </div>
          </div>

          {/* Condition Verification Summary */}
          {comparison && (
            <div className="p-4 bg-[#191c1a] rounded-xl border border-white/5 space-y-2">
              <span className="text-xs font-mono font-semibold text-[#8e9379] uppercase tracking-wider block">
                Verification Details
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[#8e9379] block">Format:</span>
                  <span className="text-white font-medium capitalize">
                    {comparison.agreedFormat?.toLowerCase().replace(/_/g, " ") ?? "Standard"}
                  </span>
                </div>
                <div>
                  <span className="text-[#8e9379] block">Payment:</span>
                  <span className="text-white font-medium capitalize">
                    {booking.paymentStatus?.toLowerCase().replace(/_/g, " ")}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Match Outcome Section (if confirmed/played) */}
          {booking.status === "CONFIRMED" && (
            <BookingOutcomeSection booking={booking} onUpdated={onClose} />
          )}

          {/* Destructive Decline Confirmation Inline Panel */}
          {showDeclineConfirm && (
            <div
              role="alert"
              aria-live="polite"
              className="p-4 bg-[#93000a]/20 border border-[#ff5449]/40 rounded-xl space-y-3"
            >
              <div>
                <span className="font-bold text-sm text-[#ffb4ab] block">
                  Decline Booking Request?
                </span>
                <span className="text-xs text-[#c4c9ac] mt-0.5 block">
                  Declining releases this pitch time slot back to available inventory.
                </span>
              </div>

              <div>
                <label htmlFor="decline-reason-input" className="block text-xs font-semibold text-[#c4c9ac] mb-1">
                  Reason for decline (Optional):
                </label>
                <input
                  id="decline-reason-input"
                  type="text"
                  placeholder="e.g. Venue maintenance scheduled."
                  value={declineReason}
                  onChange={(e) => setDeclineReason(e.target.value)}
                  className="min-h-[44px] w-full bg-[#111412] border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-[#8e9379] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5449]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDeclineConfirm(false)}
                  disabled={isProcessing}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-white/10 text-xs font-semibold text-[#c4c9ac] hover:text-white flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeclineSubmit}
                  disabled={isProcessing}
                  className="min-h-[44px] px-5 py-2 rounded-lg bg-[#ff5449] hover:bg-[#d9382f] text-white text-xs font-headline font-bold uppercase tracking-wider transition-all flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {isProcessing ? "Declining." : "Confirm Decline"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="p-4 border-t border-white/10 bg-[#151916] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="min-h-[44px] px-4 py-2.5 rounded-lg border border-white/10 text-xs font-headline font-semibold text-[#c4c9ac] hover:text-white transition-all flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Close
          </button>

          {isPending && !showDeclineConfirm && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDeclineConfirm(true)}
                disabled={isProcessing || isExpired}
                className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#ff5449]/40 hover:bg-[#ff5449]/10 text-[#ffb4ab] text-xs font-headline font-bold uppercase tracking-wider transition-all disabled:opacity-50 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5449]"
              >
                Decline
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmit}
                disabled={isProcessing || isExpired}
                className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#c3f400] hover:bg-[#b0dc00] text-black text-xs font-headline font-bold uppercase tracking-wider transition-all shadow-[0_0_15px_rgba(195,244,0,0.3)] disabled:opacity-50 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
              >
                {isProcessing ? "Processing." : "Confirm Booking"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
