import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { BookingDetailDto, BookingTeamOutcomeType, OfflinePaymentStatus } from "@footconnect/shared";
import { api, isStateConflict } from "@/lib/api";
import { invalidateOwnerBookingQueries } from "@/lib/bookingQueries";
import { useCommandKeys } from "@/lib/idempotency";

/** Shown when the API says the request moved on (expired, cancelled, already decided). */
export const REQUEST_CONFLICT_MESSAGE =
  "This booking request has expired or was cancelled meanwhile. The requests queue has been updated.";
const STATE_CHANGED_MESSAGE = "This booking or match changed in the meantime. Details have been refreshed.";

const PAYMENT_LABELS: Record<OfflinePaymentStatus, string> = {
  PAID_AT_VENUE: "Paid at venue",
  WAIVED: "Waived",
  UNPAID: "Unpaid",
};

type Invalidation = Parameters<typeof invalidateOwnerBookingQueries>[1];

interface CommandSpec {
  /** Names the command for its idempotency key; `null` for a command the API takes no key for. */
  command: string | null;
  call: (key: string) => Promise<unknown>;
  success: string;
  conflict?: string;
  failure: string;
  invalidate: Invalidation;
}

/**
 * Every Booking command the Pitch Owner can send, with one shared status. A command's key is
 * settled on success or `STATE_CONFLICT` and kept on other errors, so a retry replays it.
 */
export function useBookingCommands() {
  const queryClient = useQueryClient();
  const { keyFor, settle } = useCommandKeys();
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function run(spec: CommandSpec): Promise<boolean> {
    setIsProcessing(true);
    setError(null);
    setSuccess(null);
    try {
      await spec.call(spec.command ? keyFor(spec.command) : "");
      if (spec.command) settle(spec.command);
      setSuccess(spec.success);
      await invalidateOwnerBookingQueries(queryClient, spec.invalidate);
      return true;
    } catch (err: unknown) {
      if (isStateConflict(err)) {
        if (spec.command) settle(spec.command);
        setError(spec.conflict ?? STATE_CHANGED_MESSAGE);
        await invalidateOwnerBookingQueries(queryClient, spec.invalidate);
      } else {
        setError(err instanceof Error ? err.message : spec.failure);
      }
      return false;
    } finally {
      setIsProcessing(false);
    }
  }

  return {
    isProcessing,
    error,
    success,
    clearMessages() {
      setError(null);
      setSuccess(null);
    },
    confirm: (bookingId: string, conflict?: string) =>
      run({
        command: `confirm:${bookingId}`,
        call: (key) => api.confirmBooking(bookingId, key),
        success: "Booking confirmed! Match has been scheduled.",
        conflict: conflict ?? REQUEST_CONFLICT_MESSAGE,
        failure: "Failed to confirm booking.",
        invalidate: { bookingId },
      }),
    decline: (bookingId: string, reason: string, conflict?: string) =>
      run({
        command: `decline:${bookingId}`,
        call: (key) => api.declineBooking(bookingId, key, { reason }),
        success: "Booking declined. Slot returned to available inventory.",
        conflict: conflict ?? REQUEST_CONFLICT_MESSAGE,
        failure: "Failed to decline booking.",
        invalidate: { bookingId },
      }),
    cancel: (bookingId: string, reason: string) =>
      run({
        command: `cancel:${bookingId}`,
        call: (key) => api.cancelBooking(bookingId, { reason }, key),
        success: "Booking cancelled. Neither team was penalised for this owner cancellation.",
        conflict: "Could not cancel: this match has already ended or the booking state has changed.",
        failure: "Failed to cancel booking.",
        invalidate: { bookingId },
      }),
    submitScore: (booking: { id: string; matchId?: string | null }, homeScore: number, awayScore: number) =>
      run({
        command: `score:${booking.id}`,
        call: (key) => api.submitMatchResult(booking.matchId as string, { homeScore, awayScore }, key),
        success: "Score submitted successfully! Consensus verification in progress.",
        failure: "Failed to submit score.",
        invalidate: { bookingId: booking.id, matchId: booking.matchId },
      }),
    reportOutcome: (
      booking: Pick<BookingDetailDto, "id" | "challengerTeamId" | "opponentTeamId">,
      outcomes: { challenger: BookingTeamOutcomeType; opponent: BookingTeamOutcomeType },
      notes: string,
    ) =>
      run({
        command: `outcome:${booking.id}`,
        call: (key) =>
          api.reportBookingOutcome(
            booking.id,
            {
              notes: notes.trim() || undefined,
              outcomes: [
                { teamId: booking.challengerTeamId, type: outcomes.challenger },
                { teamId: booking.opponentTeamId, type: outcomes.opponent },
              ],
            },
            key,
          ),
        success: "Outcome report submitted successfully! Teams have 24 hours to review.",
        failure: "Failed to submit outcome report. Please check input and try again.",
        invalidate: { bookingId: booking.id, teamIds: [booking.challengerTeamId, booking.opponentTeamId] },
      }),
    updatePayment: (bookingId: string, paymentStatus: OfflinePaymentStatus) =>
      run({
        command: null,
        call: () => api.updateBookingPaymentStatus(bookingId, { paymentStatus }),
        success: `Payment status updated to [${PAYMENT_LABELS[paymentStatus]}].`,
        failure: "Failed to update payment status.",
        invalidate: { bookingId },
      }),
  };
}
