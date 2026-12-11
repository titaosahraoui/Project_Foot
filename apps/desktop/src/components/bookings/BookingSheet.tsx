import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { BookingDetailDto, BookingDto, MatchResultViewerState } from "@footconnect/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetFooter } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import { bookingActions } from "@/lib/bookingPresentation";
import { queryKeys } from "@/lib/queryKeys";
import { useNow } from "@/lib/useNow";
import { BookingOutcomeForm } from "./BookingOutcomeForm";
import { BookingPaymentToggle } from "./BookingPaymentToggle";
import { BookingReasonForm } from "./BookingReasonForm";
import { BookingScoreForm } from "./BookingScoreForm";
import { BookingSheetHeader } from "./BookingSheetHeader";
import { BookingTeams } from "./BookingTeams";
import { useBookingCommands } from "./useBookingCommands";

interface BookingSheetProps {
  bookingId: string;
  /** Shown until the full detail arrives. */
  initialBooking?: BookingDto | BookingDetailDto;
  open: boolean;
  onClose: () => void;
  /** Open on the decline form (the Requests "Decline" button). */
  initialDeclineOpen?: boolean;
}

/** One Booking in a panel at the right, with every command the Pitch Owner can send on it. */
export function BookingSheet({ bookingId, initialBooking, open, onClose, initialDeclineOpen = false }: BookingSheetProps) {
  const commands = useBookingCommands();
  const [reasonFor, setReasonFor] = useState<"decline" | "cancel" | null>(initialDeclineOpen ? "decline" : null);

  const { data: detail } = useQuery<BookingDetailDto>({
    queryKey: queryKeys.bookingDetail(bookingId),
    queryFn: () => api.getBooking(bookingId),
    enabled: open && !!bookingId,
  });
  const booking = detail ?? (initialBooking as BookingDetailDto | undefined);
  // Wake at the response deadline itself, so Confirm and Decline go the moment it passes.
  const now = useNow(booking?.status === "PENDING_OWNER_CONFIRMATION" ? booking.ownerResponseDeadline : null);

  const { data: matchState } = useQuery<MatchResultViewerState>({
    queryKey: queryKeys.matchResultStatus(booking?.matchId),
    queryFn: () => api.getMatchResultStatus(booking?.matchId as string),
    enabled: open && !!booking?.matchId,
  });

  if (!booking) return null;

  const { isProcessing } = commands;
  const actions = bookingActions(booking, now);
  // The Booking flag says the game ended; the match state says whether a score is still owed.
  const scoreDue = Boolean(
    booking.viewerPermissions?.canSubmitScore &&
      matchState?.viewerRole === "PITCH_OWNER" &&
      !matchState.hasViewerSubmitted &&
      !matchState.result,
  );
  const comparison = booking.comparison ?? booking.acceptedConditions;
  const failing = comparison
    ? [!comparison.formatMatches && "Format", !comparison.withinWindow && "time window", !comparison.withinRadius && "area"].filter(
        (item): item is string => !!item,
      )
    : [];
  // A reason form only makes sense while its command is still on offer.
  const reasonOpen = reasonFor === "decline" ? actions.decline : reasonFor === "cancel" ? actions.cancel : false;
  const showFooter = !reasonOpen && (actions.confirm || actions.decline || actions.cancel);

  async function sendReason(reason: string) {
    const ok = reasonFor === "decline" ? await commands.decline(booking!.id, reason) : await commands.cancel(booking!.id, reason);
    if (ok) setReasonFor(null);
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next && !isProcessing) onClose();
      }}
      disablePointerDismissal={isProcessing}
    >
      <SheetContent side="right" className="w-full gap-0 p-0 data-[side=right]:sm:max-w-[440px]">
        <BookingSheetHeader booking={booking} now={now} expired={actions.expired} />

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {commands.error && (
            <Alert variant="destructive">
              <AlertDescription>{commands.error}</AlertDescription>
            </Alert>
          )}

          <BookingTeams booking={booking} />

          {comparison && (
            <p className="text-sm text-muted-foreground">
              {failing.length === 0
                ? "Matches the challenge: Format, time window and area."
                : `Doesn't match the challenge: ${failing.join(", ")}.`}
            </p>
          )}

          {actions.markPayment && (
            <BookingPaymentToggle
              value={booking.paymentStatus}
              disabled={isProcessing}
              onChange={(next) => void commands.updatePayment(booking.id, next, booking.paymentStatus)}
            />
          )}

          <BookingOutcomeForm
            key={booking.outcomeReport ? "reported" : "open"}
            booking={booking}
            canReport={actions.reportOutcome}
            isProcessing={isProcessing}
            onReport={(outcomes, notes) => void commands.reportOutcome(booking, outcomes, notes)}
          />

          {scoreDue && booking.matchId && (
            <BookingScoreForm booking={booking} isProcessing={isProcessing} onSubmit={(home, away) => void commands.submitScore(booking, home, away)} />
          )}

          {reasonOpen && reasonFor && (
            <BookingReasonForm
              key={reasonFor}
              kind={reasonFor}
              isProcessing={isProcessing}
              onBack={() => setReasonFor(null)}
              onSubmit={(reason) => void sendReason(reason)}
            />
          )}
        </div>

        {showFooter && (
          <SheetFooter className="flex-row justify-end gap-2 border-t border-border p-4">
            {actions.decline && (
              <Button type="button" variant="outline" disabled={isProcessing} onClick={() => setReasonFor("decline")}>
                Decline
              </Button>
            )}
            {actions.confirm && (
              <Button type="button" disabled={isProcessing} onClick={() => void commands.confirm(booking.id)}>
                {isProcessing ? "Confirming…" : "Confirm Booking"}
              </Button>
            )}
            {actions.cancel && (
              <Button type="button" variant="destructive" disabled={isProcessing} onClick={() => setReasonFor("cancel")}>
                Cancel Booking
              </Button>
            )}
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
