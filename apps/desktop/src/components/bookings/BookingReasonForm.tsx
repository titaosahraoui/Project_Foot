import { useRef, useState } from "react";
import { BOOKING_MESSAGE_MAX_LENGTH } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { reasonProblem } from "@/lib/bookingPresentation";

interface BookingReasonFormProps {
  kind: "decline" | "cancel";
  isProcessing: boolean;
  onBack: () => void;
  onSubmit: (reason: string) => void;
}

/** The reason a decline or cancellation needs, written for the people it notifies. */
export function BookingReasonForm({ kind, isProcessing, onBack, onSubmit }: BookingReasonFormProps) {
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const problem = tried ? reasonProblem(reason, kind) : null;
  const decline = kind === "decline";

  return (
    <form
      className="space-y-3 rounded-lg border border-destructive/40 p-4"
      aria-label={decline ? "Decline request" : "Cancel Booking"}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (reasonProblem(reason, kind)) field.current?.focus();
        else onSubmit(reason.trim());
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="booking-reason">{decline ? "Reason for the Organizer" : "Reason for both Captains"}</Label>
        <Textarea
          id="booking-reason"
          ref={field}
          rows={3}
          autoFocus
          value={reason}
          maxLength={BOOKING_MESSAGE_MAX_LENGTH}
          aria-invalid={!!problem}
          aria-describedby="booking-reason-count booking-reason-problem"
          onChange={(e) => setReason(e.target.value)}
        />
        <div className="flex items-start justify-between gap-3 text-xs">
          {/* An alert, so the problem is read out while focus moves back to the field. */}
          <p id="booking-reason-problem" role={problem ? "alert" : undefined} className="text-destructive">
            {problem}
          </p>
          <span id="booking-reason-count" className="shrink-0 text-muted-foreground tabular-nums">
            {reason.length} / {BOOKING_MESSAGE_MAX_LENGTH}
          </span>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={isProcessing} onClick={onBack}>
          {decline ? "Back" : "Keep Booking"}
        </Button>
        <Button type="submit" variant="destructive" disabled={isProcessing}>
          {decline ? (isProcessing ? "Declining…" : "Decline request") : isProcessing ? "Cancelling…" : "Cancel Booking"}
        </Button>
      </div>
    </form>
  );
}
