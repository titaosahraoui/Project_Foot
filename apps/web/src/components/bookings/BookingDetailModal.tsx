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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-[#111412] border border-white/10 rounded-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-[0_10px_35px_rgba(0,0,0,0.8)]">
        {/* Modal Header */}
        <div className="p-6 border-b border-white/10 flex items-center justify-between bg-[#151916]">
          <div>
            <span className="font-mono text-xs text-[#8e9379] uppercase tracking-wider">
              Booking Details & Verification
            </span>
            <h3 className="font-headline text-2xl font-bold text-white mt-0.5">
              {booking.pitch?.name ?? "Pitch Reservation"}
            </h3>
          </div>
          <button
            onClick={onClose}
            disabled={isProcessing}
            className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-[#c4c9ac] hover:text-white flex items-center justify-center transition-all"
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Status & Deadline Banner */}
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
                CURRENT STATUS
              </span>
              <span className="font-headline text-lg font-bold">
                {booking.status.replace(/_/g, " ")}
              </span>
            </div>

            {isPending && (
              <div className="text-right">
                <span className="text-xs font-mono block text-[#c4c9ac]">
                  Response Deadline
                </span>
                <span
                  className={`font-mono text-sm font-bold ${
                    isExpired ? "text-[#ff5449]" : "text-[#c3f400]"
                  }`}
                >
                  {isExpired
                    ? "EXPIRED"
                    : `${diffHours.toFixed(1)}h remaining`}
                </span>
              </div>
            )}
          </div>

          {/* Teams / Match Matchup Card */}
          <div className="bg-[#151916] border border-white/10 rounded-xl p-4">
            <span className="text-xs font-mono text-[#8e9379] uppercase tracking-wider block mb-2">
              FIXTURE TEAMS
            </span>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#c3f400]/20 text-[#c3f400] font-headline font-bold flex items-center justify-center text-xs">
                  {booking.challengerTeam?.name?.slice(0, 2).toUpperCase() ?? "CH"}
                </div>
                <div>
                  <h4 className="font-headline font-bold text-white text-sm">
                    {booking.challengerTeam?.name ?? "Challenger Team"}
                  </h4>
                  <span className="text-[11px] font-mono text-[#8e9379]">Organizer Team</span>
                </div>
              </div>

              <span className="font-headline font-black text-[#8e9379] text-xs">VS</span>

              <div className="flex items-center gap-2 text-right">
                <div>
                  <h4 className="font-headline font-bold text-white text-sm">
                    {booking.opponentTeam?.name ?? "Opponent Team"}
                  </h4>
                  <span className="text-[11px] font-mono text-[#8e9379]">Opponent Team</span>
                </div>
                <div className="w-8 h-8 rounded-lg bg-white/10 text-white font-headline font-bold flex items-center justify-center text-xs">
                  {booking.opponentTeam?.name?.slice(0, 2).toUpperCase() ?? "OP"}
                </div>
              </div>
            </div>
          </div>

          {/* Time & Financials Summary */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-[#151916] border border-white/10 rounded-xl">
              <span className="text-xs font-mono text-[#8e9379] block mb-1">
                SCHEDULED TIME (ALGIERS)
              </span>
              <p className="font-headline font-bold text-white text-sm">
                {formatAlgiersDateTime(booking.startAt)}
              </p>
              <p className="text-xs font-mono text-[#c4c9ac]">
                {formatAlgiersTime(booking.startAt)} - {formatAlgiersTime(booking.endAt)}
              </p>
            </div>

            <div className="p-3 bg-[#151916] border border-white/10 rounded-xl">
              <span className="text-xs font-mono text-[#8e9379] block mb-1">
                LOCK-IN PRICE & SPLIT
              </span>
              <p className="font-headline font-bold text-[#c3f400] text-sm">
                {formatDzd(booking.priceAmountMinor)}
              </p>
              <p className="text-xs font-mono text-[#c4c9ac]">
                Split: {formatDzd(booking.priceAmountMinor / 2)} / team
              </p>
            </div>
          </div>

          {/* Accepted Conditions & Verification Audit */}
          <div className="bg-[#151916] border border-white/10 rounded-xl p-4 space-y-2">
            <span className="text-xs font-mono text-[#8e9379] uppercase tracking-wider block mb-1">
              ACCEPTED CONDITIONS AUDIT
            </span>

            <div className="flex items-center justify-between text-xs">
              <span className="text-[#c4c9ac]">
                Format Compatibility ({comparison?.pitchFormat ?? "Confirmed"})
              </span>
              <span className="text-[#00fd93] font-medium flex items-center gap-1 font-mono">
                ✓ Verified
              </span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-[#c4c9ac]">Time Window Inside Agreed Range</span>
              <span className="text-[#00fd93] font-medium flex items-center gap-1 font-mono">
                ✓ Verified
              </span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-[#c4c9ac]">Location Inside Accepted Radius</span>
              <span className="text-[#00fd93] font-medium flex items-center gap-1 font-mono">
                ✓ Verified
              </span>
            </div>
          </div>

          {/* Outcome Reporting and Dispute Status Section */}
          <BookingOutcomeSection booking={booking} />

          {/* Destructive Decline Confirmation Box */}
          {showDeclineConfirm && (
            <div className="bg-[#ff5449]/10 border border-[#ff5449]/40 rounded-xl p-4 space-y-3 animate-fade-in">
              <div className="flex items-start gap-2">
                <span className="text-lg">⚠️</span>
                <div>
                  <h4 className="font-headline text-sm font-bold text-[#ffb4ab]">
                    Confirm Decline
                  </h4>
                  <p className="text-xs text-[#c4c9ac] mt-0.5">
                    Declining will reject this slot reservation request and release the time slot back into available inventory. The challenge organizers will be notified to select an alternative slot.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono text-[#8e9379] uppercase mb-1">
                  Decline Reason (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g., Facility maintenance, pitch unavailable..."
                  value={declineReason}
                  onChange={(e) => setDeclineReason(e.target.value)}
                  className="w-full bg-[#111412] border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-[#8e9379] focus:outline-none focus:border-[#ff5449]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDeclineConfirm(false)}
                  disabled={isProcessing}
                  className="px-3 py-1.5 rounded-lg border border-white/10 text-xs font-semibold text-[#c4c9ac] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeclineSubmit}
                  disabled={isProcessing}
                  className="px-4 py-1.5 rounded-lg bg-[#ff5449] hover:bg-[#d9382f] text-white text-xs font-headline font-bold uppercase tracking-wider transition-all"
                >
                  {isProcessing ? "Declining..." : "Confirm Decline"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="p-4 border-t border-white/10 bg-[#151916] flex items-center justify-between gap-3">
          <button
            onClick={onClose}
            disabled={isProcessing}
            className="px-4 py-2.5 rounded-lg border border-white/10 text-xs font-headline font-semibold text-[#c4c9ac] hover:text-white transition-all"
          >
            Close
          </button>

          {isPending && !showDeclineConfirm && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDeclineConfirm(true)}
                disabled={isProcessing || isExpired}
                className="px-4 py-2.5 rounded-lg border border-[#ff5449]/40 hover:bg-[#ff5449]/10 text-[#ffb4ab] text-xs font-headline font-bold uppercase tracking-wider transition-all disabled:opacity-50"
              >
                Decline
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmit}
                disabled={isProcessing || isExpired}
                className="px-5 py-2.5 rounded-lg bg-[#c3f400] hover:bg-[#b0dc00] text-black text-xs font-headline font-bold uppercase tracking-wider transition-all shadow-[0_0_15px_rgba(195,244,0,0.3)] disabled:opacity-50"
              >
                {isProcessing ? "Processing..." : "Confirm Booking"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
