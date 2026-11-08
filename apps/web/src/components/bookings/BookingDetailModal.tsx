"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  BookingDetailDto,
  BookingDto,
  BookingTeamOutcomeType,
  MatchResultViewerState,
  OfflinePaymentStatus,
  TeamReliabilitySummary,
} from "@footconnect/shared";
import { api, isStateConflict } from "@/lib/api";
import { useCommandKeys } from "@/lib/idempotency";
import { formatAlgiersDateTime, formatAlgiersTime } from "@/lib/format-time";
import { formatDzd } from "@/lib/format-money";
import { getFormatBadge } from "@/lib/format-pitch";
import { invalidateOwnerBookingQueries } from "@/lib/booking-queries";
import { TeamReliabilityBadge } from "@/components/common/TeamReliabilityBadge";
import { PaymentStatusBadge } from "./PaymentStatusBadge";

interface BookingDetailModalProps {
  bookingId: string;
  initialBooking?: BookingDto | BookingDetailDto;
  isOpen: boolean;
  onClose: () => void;
  onConfirm?: (bookingId: string) => Promise<void>;
  onDecline?: (bookingId: string, reason: string) => Promise<void>;
  isProcessing?: boolean;
  initialDeclineOpen?: boolean;
}

export function BookingDetailModal({
  bookingId,
  initialBooking,
  isOpen,
  onClose,
  onConfirm,
  onDecline,
  isProcessing: externalProcessing = false,
  initialDeclineOpen = false,
}: BookingDetailModalProps) {
  const queryClient = useQueryClient();

  // Dialog panels state
  const [showDeclineConfirm, setShowDeclineConfirm] = useState(initialDeclineOpen);
  const [declineReason, setDeclineReason] = useState("");
  const [declineValidationError, setDeclineValidationError] = useState<string | null>(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelValidationError, setCancelValidationError] = useState<string | null>(null);

  // Score submission state
  const [showScoreForm, setShowScoreForm] = useState(false);
  const [homeScore, setHomeScore] = useState<number>(0);
  const [awayScore, setAwayScore] = useState<number>(0);

  // Outcome reporting state (merged from BookingOutcomeSection)
  const [challengerOutcome, setChallengerOutcome] = useState<BookingTeamOutcomeType>("COMPLETED");
  const [opponentOutcome, setOpponentOutcome] = useState<BookingTeamOutcomeType>("COMPLETED");
  const [outcomeNotes, setOutcomeNotes] = useState("");
  const [isSubmittingOutcome, setIsSubmittingOutcome] = useState(false);
  const [outcomeError, setOutcomeError] = useState<string | null>(null);
  const [outcomeSuccess, setOutcomeSuccess] = useState<string | null>(null);

  // Action status state
  const [isInternalProcessing, setIsInternalProcessing] = useState(false);
  const [isUpdatingPayment, setIsUpdatingPayment] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const { keyFor, settle } = useCommandKeys();

  const isProcessing = externalProcessing || isInternalProcessing || isSubmittingOutcome || isUpdatingPayment;

  // 1. Query full booking detail
  const { data: detailData, refetch: refetchBooking } = useQuery<BookingDetailDto>({
    queryKey: ["booking-detail", bookingId],
    queryFn: () => api.getBooking(bookingId),
    enabled: isOpen && !!bookingId,
  });

  const booking = detailData ?? (initialBooking as BookingDetailDto | undefined);

  // 2. Query match result status if matchId is present
  const { data: matchResultState, refetch: refetchMatchState } = useQuery<MatchResultViewerState>({
    queryKey: ["match-result-status", booking?.matchId],
    queryFn: () => (booking?.matchId ? api.getMatchResultStatus(booking.matchId) : Promise.reject("No matchId")),
    enabled: isOpen && !!booking?.matchId,
  });

  // 3. Query team reliability summaries for outcome section
  const { data: challengerReliability } = useQuery<TeamReliabilitySummary>({
    queryKey: ["team-reliability", booking?.challengerTeamId],
    queryFn: () => (booking?.challengerTeamId ? api.getTeamReliability(booking.challengerTeamId) : Promise.reject("No teamId")),
    enabled: isOpen && !!booking?.challengerTeamId,
  });

  const { data: opponentReliability } = useQuery<TeamReliabilitySummary>({
    queryKey: ["team-reliability", booking?.opponentTeamId],
    queryFn: () => (booking?.opponentTeamId ? api.getTeamReliability(booking.opponentTeamId) : Promise.reject("No teamId")),
    enabled: isOpen && !!booking?.opponentTeamId,
  });

  if (!isOpen || !booking) return null;

  const isPending = booking.status === "PENDING_OWNER_CONFIRMATION";
  const isConfirmed = booking.status === "CONFIRMED";
  const isExpiredStatus = booking.status === "EXPIRED";
  const isCancelledByOwner = booking.status === "CANCELLED_BY_OWNER";
  const isCancelledByTeam = booking.status === "CANCELLED_BY_TEAM";
  const isDeclinedStatus = booking.status === "DECLINED";

  const isDeadlinePassed = new Date(booking.ownerResponseDeadline).getTime() <= Date.now();

  // Every action is gated on the API's per-Booking flags
  const canConfirm = Boolean(booking.viewerPermissions?.canConfirm);
  const canDecline = Boolean(booking.viewerPermissions?.canDecline);
  const canCancel = Boolean(isConfirmed && booking.viewerPermissions?.canCancel);

  // Outcome reporting strictly permitted when API says it is allowed
  const canReportOutcome = Boolean(booking.viewerPermissions?.canReportOutcome);

  // Payment marking permitted for pitch owner on confirmed bookings (works before and after match)
  const canMarkPayment = Boolean(isConfirmed && booking.viewerPermissions?.canMarkPayment);

  // The Booking flag says the game ended; the match state says whether a score is still owed
  const canSubmitScore = Boolean(
    booking.viewerPermissions?.canSubmitScore &&
      matchResultState?.viewerRole === "PITCH_OWNER" &&
      !matchResultState.hasViewerSubmitted &&
      !matchResultState.result,
  );

  const handleConfirmSubmit = async () => {
    setIsInternalProcessing(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      if (onConfirm) {
        await onConfirm(booking.id);
      } else {
        await api.confirmBooking(booking.id, keyFor("confirm"));
        settle("confirm");
        await invalidateOwnerBookingQueries(queryClient, { bookingId: booking.id });
      }
      setActionSuccess("Booking confirmed! Match has been scheduled.");
      await refetchBooking();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to confirm booking.";
      if (isStateConflict(err)) {
        settle("confirm");
        setActionError("This booking request has expired or was cancelled meanwhile. Details have been refreshed.");
        await invalidateOwnerBookingQueries(queryClient, { bookingId: booking.id });
        await refetchBooking();
      } else {
        setActionError(message);
      }
    } finally {
      setIsInternalProcessing(false);
    }
  };

  const handleDeclineSubmit = async () => {
    const reason = declineReason.trim();
    if (!reason) {
      setDeclineValidationError("Tell the Organizer why you are declining.");
      return;
    }
    setDeclineValidationError(null);
    setIsInternalProcessing(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      if (onDecline) {
        await onDecline(booking.id, reason);
      } else {
        await api.declineBooking(booking.id, keyFor("decline"), { reason });
        settle("decline");
        await invalidateOwnerBookingQueries(queryClient, { bookingId: booking.id });
      }
      setShowDeclineConfirm(false);
      setActionSuccess("Booking declined. Slot returned to available inventory.");
      await refetchBooking();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to decline booking.";
      if (isStateConflict(err)) {
        settle("decline");
        setActionError("This booking request has expired or was cancelled meanwhile. Details have been refreshed.");
        await invalidateOwnerBookingQueries(queryClient, { bookingId: booking.id });
        await refetchBooking();
      } else {
        setActionError(message);
      }
    } finally {
      setIsInternalProcessing(false);
    }
  };

  const handleCancelSubmit = async () => {
    if (!cancelReason.trim()) {
      setCancelValidationError("A cancellation reason is required for pitch owner cancellations.");
      return;
    }

    setCancelValidationError(null);
    setIsInternalProcessing(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await api.cancelBooking(
        booking.id,
        { reason: cancelReason.trim() },
        keyFor("cancel"),
      );
      settle("cancel");
      setShowCancelConfirm(false);
      setActionSuccess("Booking cancelled. Neither team was penalised for this owner cancellation.");
      await invalidateOwnerBookingQueries(queryClient, { bookingId: booking.id });
      await refetchBooking();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to cancel booking.";
      if (isStateConflict(err)) {
        settle("cancel");
        setActionError("Could not cancel: This match has already ended or booking state has changed.");
        await refetchBooking();
      } else {
        setActionError(message);
      }
    } finally {
      setIsInternalProcessing(false);
    }
  };

  const handleSubmitScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking.matchId) return;

    setIsInternalProcessing(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await api.submitMatchResult(
        booking.matchId,
        {
          homeScore: Number(homeScore),
          awayScore: Number(awayScore),
        },
        keyFor("score"),
      );
      settle("score");

      setActionSuccess("Score submitted successfully! Consensus verification in progress.");
      setShowScoreForm(false);
      await invalidateOwnerBookingQueries(queryClient, {
        bookingId: booking.id,
        matchId: booking.matchId,
      });
      await refetchMatchState();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Failed to submit score.");
    } finally {
      setIsInternalProcessing(false);
    }
  };

  const handleReportOutcomeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingOutcome(true);
    setOutcomeError(null);
    setOutcomeSuccess(null);

    try {
      const outcomes = [
        { teamId: booking.challengerTeamId, type: challengerOutcome },
        { teamId: booking.opponentTeamId, type: opponentOutcome },
      ];

      await api.reportBookingOutcome(
        booking.id,
        {
          notes: outcomeNotes.trim() || undefined,
          outcomes,
        },
        keyFor("outcome"),
      );
      settle("outcome");

      setOutcomeSuccess("Outcome report submitted successfully! Teams have 24 hours to review.");
      await invalidateOwnerBookingQueries(queryClient, {
        bookingId: booking.id,
        teamIds: [booking.challengerTeamId, booking.opponentTeamId],
      });
      await refetchBooking();
    } catch (err: unknown) {
      setOutcomeError(
        err instanceof Error ? err.message : "Failed to submit outcome report. Please check input and try again.",
      );
    } finally {
      setIsSubmittingOutcome(false);
    }
  };

  const handleUpdatePaymentStatus = async (newStatus: OfflinePaymentStatus) => {
    setIsUpdatingPayment(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await api.updateBookingPaymentStatus(booking.id, {
        paymentStatus: newStatus,
      });
      const statusLabel =
        newStatus === "PAID_AT_VENUE"
          ? "Paid at venue"
          : newStatus === "WAIVED"
            ? "Waived"
            : "Unpaid";
      setActionSuccess(`Payment status updated to [${statusLabel}].`);
      await invalidateOwnerBookingQueries(queryClient, { bookingId: booking.id });
      await refetchBooking();
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update payment status.",
      );
    } finally {
      setIsUpdatingPayment(false);
    }
  };

  const conditionComparison = booking.comparison ?? booking.acceptedConditions;
  const formatLabel = getFormatBadge(booking.format);
  const gameOptionLabel = booking.durationMinutes
    ? `${formatLabel} · ${booking.durationMinutes} min`
    : formatLabel;
  const outcomeReport = booking.outcomeReport;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
    >
      <div className="bg-surface border border-white/10 rounded-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-[0_10px_35px_rgba(0,0,0,0.8)]">
        {/* Modal Header */}
        <div className="p-6 border-b border-white/10 flex items-center justify-between bg-surface-panel">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-outline uppercase tracking-wider">
                Booking Details & Actions
              </span>
              <span className="text-[10px] font-mono text-outline bg-white/5 px-2 py-0.5 rounded">
                Africa/Algiers
              </span>
            </div>
            <h2 id="booking-modal-title" className="font-headline text-2xl font-bold text-white mt-0.5">
              {booking.pitch?.name ?? "Pitch Booking"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            aria-label="Close dialog"
            className="min-w-[44px] min-h-[44px] rounded-lg bg-white/5 hover:bg-white/10 text-on-surface-variant hover:text-white flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Action Notification Messages */}
          {actionError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-alert/15 border border-alert/40 text-error text-xs space-y-1"
            >
              <span className="font-bold block">Action Notice</span>
              <p>{actionError}</p>
            </div>
          )}

          {actionSuccess && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-success/15 border border-success/40 text-success text-xs font-medium"
            >
              {actionSuccess}
            </div>
          )}

          {/* Status & Deadline Banner */}
          <div
            className={`p-4 rounded-xl border flex items-center justify-between ${
              isConfirmed
                ? "bg-success/10 border-success/30 text-success"
                : isPending
                  ? "bg-brand/10 border-brand/30 text-brand"
                  : isExpiredStatus
                    ? "bg-alert/10 border-alert/30 text-error"
                    : "bg-outline/10 border-white/10 text-on-surface-variant"
            }`}
          >
            <div>
              <span className="text-xs font-mono font-semibold uppercase tracking-wider block">
                STATUS: [{booking.status.replace(/_/g, " ")}]
              </span>
              <span className="font-headline text-lg font-bold block mt-0.5">
                {booking.status.replace(/_/g, " ")}
              </span>
            </div>
            {isPending && (
              <div className="text-right">
                <span className="text-xs font-mono text-outline block">Response Due</span>
                <span
                  className={`text-xs font-mono font-bold block ${
                    isDeadlinePassed ? "text-alert" : "text-brand"
                  }`}
                >
                  {isDeadlinePassed ? "[EXPIRED] Passed" : formatAlgiersTime(booking.ownerResponseDeadline)}
                </span>
              </div>
            )}
          </div>

          {/* Historical or Expired Notice Banners */}
          {isExpiredStatus && (
            <div className="p-4 rounded-xl bg-alert/10 border border-alert/30 text-error space-y-1">
              <span className="font-bold text-sm block">⚠️ Request Expired</span>
              <p className="text-xs text-on-surface-variant">
                This booking request expired at {formatAlgiersDateTime(booking.ownerResponseDeadline)} because it was not confirmed before the deadline. The pitch slot has been released back to available inventory.
              </p>
            </div>
          )}

          {isCancelledByOwner && (
            <div className="p-4 rounded-xl bg-outline/15 border border-outline/40 text-on-surface-variant space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-white">🛑 Cancelled by Pitch Owner</span>
                <span className="text-[10px] font-mono text-success px-2 py-0.5 rounded bg-success/10 border border-success/30">
                  RELIABILITY NEUTRAL
                </span>
              </div>
              {booking.cancellationReason && (
                <div className="bg-black/40 p-2.5 rounded border border-white/5 text-xs text-white italic">
                  &quot;{booking.cancellationReason}&quot;
                </div>
              )}
              <p className="text-[11px] text-outline">
                Owner cancellation never penalises either team. It is excluded from reliability calculations and standings for both teams.
              </p>
            </div>
          )}

          {isCancelledByTeam && (
            <div className="p-4 rounded-xl bg-warning/15 border border-warning/40 text-warning space-y-2">
              <span className="font-bold text-sm block">🛑 Cancelled by Team</span>
              {booking.cancellationReason && (
                <div className="bg-black/40 p-2.5 rounded border border-white/5 text-xs text-white italic">
                  &quot;{booking.cancellationReason}&quot;
                </div>
              )}
              {booking.isLateCancellation && (
                <p className="text-[11px] text-alert font-mono">
                  Late cancellation (&lt; 6 hours before match start).
                </p>
              )}
            </div>
          )}

          {isDeclinedStatus && (
            <div className="p-4 rounded-xl bg-alert/10 border border-alert/30 text-error space-y-2">
              <span className="font-bold text-sm block">❌ Booking Declined</span>
              {booking.cancellationReason && (
                <div className="bg-black/40 p-2.5 rounded border border-white/5 text-xs text-white italic">
                  Reason: &quot;{booking.cancellationReason}&quot;
                </div>
              )}
            </div>
          )}

          {/* Pitch, Slot, Price & Payment */}
          <div className="bg-surface-tile p-4 rounded-xl border border-white/5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <span className="font-mono text-xs text-outline uppercase tracking-wider block">
                Pitch, Price & Payment
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-outline uppercase">Payment:</span>
                <PaymentStatusBadge status={booking.paymentStatus} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-outline block">Pitch</span>
                <span className="text-white font-semibold">
                  {booking.pitch?.name ?? "Pitch"}
                </span>
                {booking.pitch?.surface && (
                  <span className="text-outline block text-[11px]">
                    Surface: {booking.pitch.surface.replace(/_/g, " ")}
                  </span>
                )}
              </div>

              <div>
                <span className="text-outline block">Total Price</span>
                <span className="text-brand font-sans font-bold text-base">
                  {formatDzd(booking.priceAmountMinor)}
                </span>
                <span className="text-outline block text-[11px]">Pay at Venue (Offline)</span>
              </div>

              <div>
                <span className="text-outline block">Date & Time</span>
                <span className="text-white font-semibold">
                  {formatAlgiersDateTime(booking.startAt).split(",")[0]}
                </span>
                <span className="text-on-surface-variant block text-[11px]">
                  {formatAlgiersTime(booking.startAt)} – {formatAlgiersTime(booking.endAt)}
                </span>
              </div>

              <div>
                <span className="text-outline block">Game Option</span>
                <span className="text-white font-semibold">
                  {gameOptionLabel}
                </span>
              </div>
            </div>

            {/* Payment Marking Controls (Pitch Owner on Confirmed Bookings) */}
            {canMarkPayment && (
              <div className="pt-3 border-t border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface p-3 rounded-lg border border-white/5">
                <div>
                  <span className="font-mono text-xs font-bold text-white block">
                    Record Offline Payment
                  </span>
                  <span className="text-[11px] text-outline block">
                    Settled at venue. Never affects team reliability or match results.
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {booking.paymentStatus !== "PAID_AT_VENUE" && (
                    <button
                      type="button"
                      onClick={() => handleUpdatePaymentStatus("PAID_AT_VENUE")}
                      disabled={isProcessing || isUpdatingPayment}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-success/15 hover:bg-success/25 border border-success/40 text-success text-xs font-headline font-bold uppercase tracking-wider transition-all disabled:opacity-50"
                    >
                      {isUpdatingPayment ? "Saving…" : "Mark Paid at Venue"}
                    </button>
                  )}
                  {booking.paymentStatus !== "WAIVED" && (
                    <button
                      type="button"
                      onClick={() => handleUpdatePaymentStatus("WAIVED")}
                      disabled={isProcessing || isUpdatingPayment}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-waived/15 hover:bg-waived/25 border border-waived/40 text-waived text-xs font-headline font-bold uppercase tracking-wider transition-all disabled:opacity-50"
                    >
                      {isUpdatingPayment ? "Saving…" : "Mark Waived"}
                    </button>
                  )}
                  {booking.paymentStatus !== "UNPAID" && (
                    <button
                      type="button"
                      onClick={() => handleUpdatePaymentStatus("UNPAID")}
                      disabled={isProcessing || isUpdatingPayment}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-on-surface-variant hover:text-white text-xs font-headline font-semibold uppercase tracking-wider transition-all disabled:opacity-50"
                    >
                      {isUpdatingPayment ? "Saving…" : "Undo to Unpaid"}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Teams & Reliability */}
          <div className="bg-surface-tile p-4 rounded-xl border border-white/5 space-y-3">
            <span className="font-mono text-xs text-outline uppercase tracking-wider block">
              Competing Teams & Reliability
            </span>

            <div className="space-y-3">
              {/* Challenger Team */}
              <div className="p-3 rounded-lg bg-surface border border-white/5 flex items-center justify-between">
                <div>
                  <span className="text-xs text-outline block">Challenger (Organizer)</span>
                  <span className="font-headline font-bold text-white text-sm">
                    {booking.challengerTeam?.name ?? "Challenger Team"}
                  </span>
                </div>
                <TeamReliabilityBadge teamId={booking.challengerTeamId} />
              </div>

              {/* Opponent Team */}
              <div className="p-3 rounded-lg bg-surface border border-white/5 flex items-center justify-between">
                <div>
                  <span className="text-xs text-outline block">Challenged Opponent</span>
                  <span className="font-headline font-bold text-white text-sm">
                    {booking.opponentTeam?.name ?? "Opponent Team"}
                  </span>
                </div>
                <TeamReliabilityBadge teamId={booking.opponentTeamId} />
              </div>
            </div>
          </div>

          {/* Challenge Condition Verification Check */}
          {conditionComparison && (
            <div className="bg-surface-tile p-4 rounded-xl border border-white/5 space-y-2">
              <span className="font-mono text-xs text-outline uppercase tracking-wider block">
                Challenge Compatibility Check
              </span>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div
                  className={`p-2 rounded border ${
                    conditionComparison.formatMatches
                      ? "bg-success/10 border-success/30 text-success"
                      : "bg-alert/10 border-alert/30 text-error"
                  }`}
                >
                  <span className="block text-[10px] font-mono">Format</span>
                  <span className="font-bold">{conditionComparison.formatMatches ? "Matches" : "Mismatch"}</span>
                </div>
                <div
                  className={`p-2 rounded border ${
                    conditionComparison.withinWindow
                      ? "bg-success/10 border-success/30 text-success"
                      : "bg-alert/10 border-alert/30 text-error"
                  }`}
                >
                  <span className="block text-[10px] font-mono">Time Window</span>
                  <span className="font-bold">{conditionComparison.withinWindow ? "In Window" : "Out of Window"}</span>
                </div>
                <div
                  className={`p-2 rounded border ${
                    conditionComparison.withinRadius
                      ? "bg-success/10 border-success/30 text-success"
                      : "bg-alert/10 border-alert/30 text-error"
                  }`}
                >
                  <span className="block text-[10px] font-mono">Radius</span>
                  <span className="font-bold">{conditionComparison.withinRadius ? "Within Area" : "Too Far"}</span>
                </div>
              </div>
            </div>
          )}

          {/* Score Submission Section (if match fixture exists and match has ended) */}
          {canSubmitScore && (
            <div className="bg-surface-tile p-4 rounded-xl border border-brand/30 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono text-xs text-brand uppercase tracking-wider block">
                    Match Result Submission
                  </span>
                  <h4 className="font-headline font-bold text-white text-sm">
                    Submit Independent Pitch Owner Score
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setShowScoreForm(!showScoreForm)}
                  className="px-3 py-1.5 rounded-lg border border-brand/40 text-xs text-brand font-headline font-semibold hover:bg-brand/10"
                >
                  {showScoreForm ? "Hide Form" : "Enter Score"}
                </button>
              </div>

              {showScoreForm && (
                <form onSubmit={handleSubmitScore} className="space-y-3 pt-2 border-t border-white/5">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="home-score-input" className="block text-xs font-mono text-on-surface-variant mb-1">
                        {booking.challengerTeam?.name ?? "Home Team"} Score:
                      </label>
                      <input
                        id="home-score-input"
                        type="number"
                        min="0"
                        max="99"
                        value={homeScore}
                        onChange={(e) => setHomeScore(Math.max(0, parseInt(e.target.value, 10) || 0))}
                        className="w-full bg-surface border border-white/10 rounded-lg px-3 py-2 text-white font-mono text-center font-bold text-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="away-score-input" className="block text-xs font-mono text-on-surface-variant mb-1">
                        {booking.opponentTeam?.name ?? "Away Team"} Score:
                      </label>
                      <input
                        id="away-score-input"
                        type="number"
                        min="0"
                        max="99"
                        value={awayScore}
                        onChange={(e) => setAwayScore(Math.max(0, parseInt(e.target.value, 10) || 0))}
                        className="w-full bg-surface border border-white/10 rounded-lg px-3 py-2 text-white font-mono text-center font-bold text-lg"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={isProcessing}
                      className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-press text-on-brand text-xs font-headline font-bold uppercase tracking-wider"
                    >
                      {isProcessing ? "Submitting…" : "Submit Score"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Outcome Reporting Section (Merged directly) */}
          <div className="space-y-4 pt-4 border-t border-white/10">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono text-xs text-outline uppercase tracking-wider block">
                  Reputation & Reliability
                </span>
                <h4 className="font-headline text-lg font-bold text-white">
                  Booking Outcome & Reliability
                </h4>
              </div>
              {outcomeReport ? (
                <span className="px-2.5 py-1 rounded bg-success/10 border border-success/30 text-success font-mono text-xs font-semibold uppercase">
                  Reported
                </span>
              ) : canReportOutcome ? (
                <span className="px-2.5 py-1 rounded bg-brand/10 border border-brand/30 text-brand font-mono text-xs font-semibold uppercase">
                  Report Due
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10 text-on-surface-variant font-mono text-xs">
                  Not Available Yet
                </span>
              )}
            </div>

            {/* System Rules: Effect on Reliability */}
            <div className="bg-surface-panel border border-white/10 rounded-xl p-4 text-xs space-y-2">
              <span className="font-mono text-[11px] font-semibold text-brand uppercase tracking-wider block">
                ⚡ Reliability System Rules
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono text-[11px]">
                <div className="p-2 rounded bg-black/40 border border-white/5">
                  <span className="text-success font-bold block">COMPLETED</span>
                  <span className="text-on-surface-variant">+4 quarter-points (100%)</span>
                </div>
                <div className="p-2 rounded bg-black/40 border border-white/5">
                  <span className="text-warning font-bold block">LATE CANCEL</span>
                  <span className="text-on-surface-variant">+1 quarter-point (25%)</span>
                </div>
                <div className="p-2 rounded bg-black/40 border border-white/5">
                  <span className="text-alert font-bold block">NO SHOW</span>
                  <span className="text-on-surface-variant">0 quarter-points (0%)</span>
                </div>
                <div className="p-2 rounded bg-black/40 border border-white/5">
                  <span className="text-outline font-bold block">OWNER CANCEL</span>
                  <span className="text-on-surface-variant">Excluded (Neutral)</span>
                </div>
              </div>
            </div>

            {/* Existing Outcome Report View */}
            {outcomeReport ? (
              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-surface-panel border border-white/10 space-y-3">
                  <div className="flex items-center justify-between border-b border-white/5 pb-2">
                    <span className="font-mono text-xs text-outline uppercase">Original Report</span>
                    <span className="font-mono text-xs text-on-surface-variant">
                      Reported {formatAlgiersDateTime(outcomeReport.reportedAt)}
                    </span>
                  </div>

                  {outcomeReport.notes && (
                    <div className="text-xs bg-black/30 p-2.5 rounded border border-white/5">
                      <span className="text-outline font-mono uppercase block text-[10px] mb-0.5">Owner Notes:</span>
                      <p className="text-white italic">&quot;{outcomeReport.notes}&quot;</p>
                    </div>
                  )}

                  <div className="space-y-2 pt-1">
                    {outcomeReport.teamOutcomes?.map((to) => {
                      const isChallenger = to.teamId === booking.challengerTeamId;
                      const teamName = isChallenger
                        ? (booking.challengerTeam?.name ?? "Challenger Team")
                        : (booking.opponentTeam?.name ?? "Opponent Team");

                      return (
                        <div key={to.id} className="p-3 rounded-lg bg-black/40 border border-white/10 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-headline font-bold text-white text-sm">{teamName}</span>
                            <span className="font-mono text-xs text-brand font-bold uppercase">{to.type}</span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-mono text-outline">
                            <span>State: {to.state}</span>
                            <span>Deadline: {formatAlgiersDateTime(to.responseDeadline)}</span>
                          </div>
                          {to.dispute && (
                            <div className="p-2 rounded bg-alert/10 border border-alert/30 text-xs text-error mt-1">
                              <span>Dispute ({to.dispute.status}): &quot;{to.dispute.reason}&quot;</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : canReportOutcome ? (
              /* Outcome Reporting Form */
              <form onSubmit={handleReportOutcomeSubmit} className="space-y-4 p-4 rounded-xl bg-surface-panel border border-white/10">
                <span className="font-headline font-bold text-white text-sm block">
                  Submit Match Outcome Report
                </span>

                {outcomeError && (
                  <div className="p-3 rounded bg-alert/10 border border-alert/30 text-error text-xs">
                    {outcomeError}
                  </div>
                )}
                {outcomeSuccess && (
                  <div className="p-3 rounded bg-success/10 border border-success/30 text-success text-xs">
                    {outcomeSuccess}
                  </div>
                )}

                <div className="space-y-2">
                  <label className="block text-xs font-mono text-on-surface-variant uppercase">
                    {booking.challengerTeam?.name ?? "Challenger Team"} Outcome:
                  </label>
                  <select
                    value={challengerOutcome}
                    onChange={(e) => setChallengerOutcome(e.target.value as BookingTeamOutcomeType)}
                    className="w-full bg-surface border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="COMPLETED">COMPLETED (Attended & played)</option>
                    <option value="NO_SHOW">NO_SHOW (Did not attend without notice)</option>
                    <option value="LATE_CANCELLATION">LATE_CANCELLATION (Cancelled within 2h)</option>
                    <option value="EXCLUDED_OWNER_CANCELLATION">EXCLUDED_OWNER_CANCELLATION (Owner cancelled)</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-mono text-on-surface-variant uppercase">
                    {booking.opponentTeam?.name ?? "Opponent Team"} Outcome:
                  </label>
                  <select
                    value={opponentOutcome}
                    onChange={(e) => setOpponentOutcome(e.target.value as BookingTeamOutcomeType)}
                    className="w-full bg-surface border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="COMPLETED">COMPLETED (Attended & played)</option>
                    <option value="NO_SHOW">NO_SHOW (Did not attend without notice)</option>
                    <option value="LATE_CANCELLATION">LATE_CANCELLATION (Cancelled within 2h)</option>
                    <option value="EXCLUDED_OWNER_CANCELLATION">EXCLUDED_OWNER_CANCELLATION (Owner cancelled)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-mono text-outline uppercase">
                    Report Notes (Optional, max 500 chars):
                  </label>
                  <textarea
                    value={outcomeNotes}
                    onChange={(e) => setOutcomeNotes(e.target.value)}
                    maxLength={500}
                    placeholder="e.g. Fixture played in full with good sportsmanship."
                    rows={2}
                    className="w-full bg-surface border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-outline"
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={isProcessing}
                    className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-press text-on-brand font-headline font-bold text-xs uppercase tracking-wider"
                  >
                    {isSubmittingOutcome ? "Submitting…" : "Submit Outcome Report"}
                  </button>
                </div>
              </form>
            ) : null}
          </div>

          {/* Decline Confirmation Panel */}
          {showDeclineConfirm && (
            <div className="p-4 rounded-xl bg-alert/10 border border-alert/30 space-y-3">
              <span className="font-headline font-bold text-white text-sm block">
                Decline Booking Request
              </span>
              <p className="text-xs text-on-surface-variant">
                Are you sure you want to decline this request? The pitch slot will be returned to available inventory.
              </p>
              <div>
                <label htmlFor="decline-reason-input" className="block text-xs font-semibold text-white mb-1">
                  Reason for declining (required, shared with the Organizer):
                </label>
                <input
                  id="decline-reason-input"
                  type="text"
                  placeholder="e.g. Pitch maintenance scheduled."
                  value={declineReason}
                  onChange={(e) => {
                    setDeclineReason(e.target.value);
                    if (declineValidationError) setDeclineValidationError(null);
                  }}
                  maxLength={280}
                  required
                  aria-invalid={Boolean(declineValidationError)}
                  className="w-full bg-surface border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-outline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-alert"
                />
              </div>
              {declineValidationError && (
                <div role="alert" className="p-2.5 rounded bg-alert/20 text-error text-xs font-semibold">
                  {declineValidationError}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDeclineConfirm(false)}
                  disabled={isProcessing}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-white/10 text-xs font-semibold text-on-surface-variant hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeclineSubmit}
                  disabled={isProcessing}
                  className="min-h-[44px] px-5 py-2 rounded-lg bg-alert hover:bg-alert-press text-white text-xs font-headline font-bold uppercase tracking-wider"
                >
                  {isProcessing ? "Declining…" : "Confirm Decline"}
                </button>
              </div>
            </div>
          )}

          {/* Owner Cancellation Panel with Mandatory Reason & Reliability Note */}
          {showCancelConfirm && (
            <div className="p-4 rounded-xl bg-alert/10 border border-alert/40 space-y-3">
              <span className="font-headline font-bold text-white text-sm block">
                Cancel Confirmed Booking (Pitch Owner)
              </span>

              {/* Explicit Reliability Note */}
              <div className="p-3 rounded-lg bg-black/40 border border-success/30 text-xs space-y-1">
                <span className="font-mono text-[11px] font-bold text-success uppercase block">
                  🛡️ Reliability Protection: Excluded from Reliability
                </span>
                <p className="text-on-surface-variant text-[11px]">
                  Pitch Owner cancellation never penalises either team&apos;s reliability score or standing. Both teams remain in good standing.
                </p>
              </div>

              {cancelValidationError && (
                <div className="p-2.5 rounded bg-alert/20 text-error text-xs font-semibold">
                  {cancelValidationError}
                </div>
              )}

              <div>
                <label htmlFor="cancel-reason-input" className="block text-xs font-semibold text-white mb-1">
                  Reason for cancellation <span className="text-alert">* (Required)</span>:
                </label>
                <textarea
                  id="cancel-reason-input"
                  rows={2}
                  placeholder="e.g. Pitch flooded due to heavy rain, emergency maintenance."
                  value={cancelReason}
                  onChange={(e) => {
                    setCancelReason(e.target.value);
                    if (cancelValidationError) setCancelValidationError(null);
                  }}
                  className="w-full bg-surface border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-outline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-alert"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowCancelConfirm(false);
                    setCancelValidationError(null);
                  }}
                  disabled={isProcessing}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-white/10 text-xs font-semibold text-on-surface-variant hover:text-white"
                >
                  Keep Booking
                </button>
                <button
                  type="button"
                  onClick={handleCancelSubmit}
                  disabled={isProcessing}
                  className="min-h-[44px] px-5 py-2 rounded-lg bg-alert hover:bg-alert-press text-white text-xs font-headline font-bold uppercase tracking-wider"
                >
                  {isProcessing ? "Cancelling…" : "Confirm Cancellation"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Actions Footer */}
        <div className="p-4 border-t border-white/10 bg-surface-panel flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="min-h-[44px] px-4 py-2.5 rounded-lg border border-white/10 text-xs font-headline font-semibold text-on-surface-variant hover:text-white transition-all flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Close
          </button>

          {/* Pending Actions */}
          {isPending && !showDeclineConfirm && (
            <div className="flex items-center gap-2">
              {canDecline && (
                <button
                  type="button"
                  onClick={() => setShowDeclineConfirm(true)}
                  disabled={isProcessing}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-alert/40 hover:bg-alert/10 text-error text-xs font-headline font-bold uppercase tracking-wider transition-all disabled:opacity-50"
                >
                  Decline
                </button>
              )}
              {canConfirm && (
                <button
                  type="button"
                  onClick={handleConfirmSubmit}
                  disabled={isProcessing || isDeadlinePassed}
                  className="min-h-[44px] px-5 py-2 rounded-lg bg-brand hover:bg-brand-press text-on-brand text-xs font-headline font-bold uppercase tracking-wider shadow-[0_0_15px_rgba(195,244,0,0.3)] transition-all disabled:opacity-50"
                >
                  {isProcessing ? "Confirming…" : "Confirm Booking"}
                </button>
              )}
            </div>
          )}

          {/* Confirmed Booking Actions */}
          {isConfirmed && !showCancelConfirm && canCancel && (
            <div>
              <button
                type="button"
                onClick={() => setShowCancelConfirm(true)}
                disabled={isProcessing}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-alert/40 hover:bg-alert/10 text-error text-xs font-headline font-bold uppercase tracking-wider transition-all"
              >
                Cancel Booking
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
