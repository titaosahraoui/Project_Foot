import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { BookingDetailDto, BookingTeamOutcomeType, OfflinePaymentStatus } from "@footconnect/shared";
import { api, isStateConflict } from "@/lib/api";
import { PAYMENT_LABELS } from "@/lib/bookingPresentation";
import { invalidateOwnerBookingQueries } from "@/lib/bookingQueries";
import { useCommandKeys } from "@/lib/idempotency";

/** Shown when the API says the request moved on (expired, cancelled, already decided). */
export const REQUEST_CONFLICT_MESSAGE = "This request expired or was cancelled in the meantime. The details are up to date.";
const STATE_CHANGED_MESSAGE = "This Booking changed in the meantime. The details are up to date.";

type Invalidation = Parameters<typeof invalidateOwnerBookingQueries>[1];

interface CommandSpec {
  /** Names the command for its idempotency key; `null` for a command the API takes no key for. */
  command: string | null;
  call: (key: string) => Promise<unknown>;
  /** The toast shown when the command succeeds. It names no duration: deadlines come from the API. */
  success: string;
  /** An action on the success toast, such as Undo. */
  undo?: () => void;
  conflict?: string;
  failure: string;
  invalidate: Invalidation;
  /**
   * Where a failure is shown: in the panel's error (`state`), or in a toast for a command started from a
   * toast, such as Undo, whose panel may already be closed.
   */
  failureIn?: "state" | "toast";
}

/**
 * Every Booking and Direct Booking command the Pitch Owner can send, with one shared status. A command's key is
 * settled on success or `STATE_CONFLICT` and kept on other errors, so a retry replays it.
 */
export function useBookingCommands() {
  const queryClient = useQueryClient();
  const { keyFor, settle } = useCommandKeys();
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Read by a toast's Undo, which can fire after a re-render or once the panel is closed.
  const running = useRef(false);

  async function run(spec: CommandSpec): Promise<boolean> {
    const showFailure = (message: string) => (spec.failureIn === "toast" ? toast.error(message) : setError(message));
    running.current = true;
    setIsProcessing(true);
    if (spec.failureIn !== "toast") setError(null);
    try {
      await spec.call(spec.command ? keyFor(spec.command) : "");
      if (spec.command) settle(spec.command);
      toast.success(spec.success, spec.undo ? { action: { label: "Undo", onClick: spec.undo } } : undefined);
      await invalidateOwnerBookingQueries(queryClient, spec.invalidate);
      return true;
    } catch (err: unknown) {
      if (isStateConflict(err)) {
        if (spec.command) settle(spec.command);
        showFailure(spec.conflict ?? STATE_CHANGED_MESSAGE);
        await invalidateOwnerBookingQueries(queryClient, spec.invalidate);
      } else {
        showFailure(err instanceof Error ? err.message : spec.failure);
      }
      return false;
    } finally {
      running.current = false;
      setIsProcessing(false);
    }
  }

  return {
    isProcessing,
    error,
    clearMessages() {
      setError(null);
    },
    confirm: (bookingId: string, conflict?: string) =>
      run({
        command: `confirm:${bookingId}`,
        call: (key) => api.confirmBooking(bookingId, key),
        success: "Booking confirmed. Both Captains get a notification.",
        conflict: conflict ?? REQUEST_CONFLICT_MESSAGE,
        failure: "The Booking could not be confirmed. Try again.",
        invalidate: { bookingId },
      }),
    decline: (bookingId: string, reason: string, conflict?: string) =>
      run({
        command: `decline:${bookingId}`,
        call: (key) => api.declineBooking(bookingId, key, { reason }),
        success: "Request declined. The Organizer can book again.",
        conflict: conflict ?? REQUEST_CONFLICT_MESSAGE,
        failure: "The request could not be declined. Try again.",
        invalidate: { bookingId },
      }),
    cancel: (bookingId: string, reason: string) =>
      run({
        command: `cancel:${bookingId}`,
        call: (key) => api.cancelBooking(bookingId, { reason }, key),
        success: "Booking cancelled. Both Captains get a notification.",
                failure: "The Booking could not be cancelled. Try again.",
        invalidate: { bookingId },
      }),
    submitScore: (booking: { id: string; matchId?: string | null }, homeScore: number, awayScore: number) =>
      run({
        command: `score:${booking.id}`,
        call: (key) => api.submitMatchResult(booking.matchId as string, { homeScore, awayScore }, key),
        success: "Score submitted.",
        failure: "The score could not be sent. Try again.",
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
        success: "Outcome reported. Both Captains can now accept or dispute it.",
        failure: "The outcome could not be reported. Try again.",
        invalidate: { bookingId: booking.id, teamIds: [booking.challengerTeamId, booking.opponentTeamId] },
      }),
    updatePayment: (bookingId: string, next: OfflinePaymentStatus, previous: OfflinePaymentStatus) =>
      savePayment((paymentStatus) => api.updateBookingPaymentStatus(bookingId, { paymentStatus }), { bookingId }, next, previous),
    updateDirectPayment: (id: string, next: OfflinePaymentStatus, previous: OfflinePaymentStatus) =>
      savePayment((paymentStatus) => api.updateDirectBookingPayment(id, { paymentStatus }), {}, next, previous),
    cancelDirect: (id: string) =>
      run({
        command: null,
        call: () => api.cancelDirectBooking(id),
        success: "Booking cancelled. The time is free again.",
        failure: "The booking could not be cancelled. Try again.",
        invalidate: {},
      }),
    markDidNotCome: (id: string) =>
      run({
        command: null,
        call: () => api.markDirectBookingDidNotCome(id),
        success: "Marked as didn't come. The time is free again.",
        failure: "The booking could not be changed. Try again.",
        invalidate: {},
      }),
    stopWeekly: (id: string) =>
      run({
        command: `stop-weekly:${id}`,
        call: (key) => api.stopWeeklyBooking(id, key),
        success: "Weekly Booking stopped. The times it gives up are free again.",
        failure: "The Weekly Booking could not be stopped. Try again.",
        invalidate: {},
      }),
  };

  /** Records the payment; the toast's Undo puts back `previous`. */
  function savePayment(
    save: (status: OfflinePaymentStatus) => Promise<unknown>,
    invalidate: Invalidation,
    next: OfflinePaymentStatus,
    previous: OfflinePaymentStatus,
    failureIn: CommandSpec["failureIn"] = "state",
  ): Promise<boolean> {
    return run({
      command: null,
      call: () => save(next),
      success: `Marked as ${PAYMENT_LABELS[next].toLowerCase()}.`,
      undo: () => {
        if (running.current) {
          toast.error("Another change is still saving. Try Undo again in a moment.");
          return;
        }
        void savePayment(save, invalidate, previous, next, "toast");
      },
      failure: "The payment could not be saved. Try again.",
      invalidate,
      failureIn,
    });
  }
}
