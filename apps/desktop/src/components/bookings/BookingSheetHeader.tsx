import type { BookingDetailDto } from "@footconnect/shared";
import { Check, CircleCheck, CirclePlay, CircleSlash, Clock, Info, Phone, Trophy, type LucideIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { answerBy, bookingStatus, type BookingTone } from "@/lib/bookingPresentation";
import { formatDzd } from "@/lib/formatMoney";
import { gameOptionLabel } from "@/lib/formatPitch";
import { formatAlgiersLongDate, formatAlgiersTime } from "@/lib/formatTime";
import { cn } from "@/lib/utils";

/** How each Booking tone is drawn: always a word, a colour and an icon. The Today board uses the same table. */
export const BOOKING_TONES: Record<BookingTone, { className: string; icon: LucideIcon }> = {
  waiting: { className: "border-warning/40 bg-warning/10 text-warning", icon: Clock },
  confirmed: { className: "border-success/40 bg-success/10 text-success", icon: Check },
  playing: { className: "border-primary text-foreground", icon: CirclePlay },
  played: { className: "border-border text-muted-foreground", icon: CircleCheck },
  direct: { className: "border-info/40 bg-info/10 text-info", icon: Phone },
  tournament: { className: "border-tournament/40 bg-tournament/10 text-tournament", icon: Trophy },
  closed: { className: "border-border text-muted-foreground", icon: CircleSlash },
};

export function BookingStatusBadge({ label, tone }: { label: string; tone: BookingTone }) {
  const { className, icon: Icon } = BOOKING_TONES[tone];
  return (
    <Badge variant="outline" className={cn("gap-1", className)}>
      <Icon aria-hidden />
      {label}
    </Badge>
  );
}

const NO_ANSWER = " If you don't answer, the request expires and the Organizer can book again.";

/** Why a Booking is where it is, in a sentence, or null when there is nothing to explain. */
function stateMessage(booking: BookingDetailDto, now: Date, expired: boolean): string | null {
  switch (booking.status) {
    case "PENDING_OWNER_CONFIRMATION":
      return expired ? answerBy(booking.ownerResponseDeadline, now) : answerBy(booking.ownerResponseDeadline, now) + NO_ANSWER;
    case "EXPIRED":
      return `This request expired at ${formatAlgiersTime(booking.ownerResponseDeadline)} because it wasn't answered in time. The Organizer can book again.`;
    case "CANCELLED_BY_OWNER":
      return "You cancelled this Booking, so neither Team's reliability changes.";
    case "CANCELLED_BY_TEAM":
      return booking.isLateCancellation
        ? "A Team cancelled this Booking less than 6 hours before kick-off, so it counts as a late cancellation."
        : "A Team cancelled this Booking.";
    case "DECLINED":
      return "You declined this request.";
    default:
      return null;
  }
}

interface BookingSheetHeaderProps {
  booking: BookingDetailDto;
  now: Date;
  /** The request's response deadline has passed. */
  expired: boolean;
}

/** The panel's title (the two Teams), when and where, the status, and why the Booking is in it. */
export function BookingSheetHeader({ booking, now, expired }: BookingSheetHeaderProps) {
  const status = bookingStatus(booking, now);
  const challenger = booking.challengerTeam?.name ?? "Challenger Team";
  const opponent = booking.opponentTeam?.name ?? "Opponent Team";
  const message = stateMessage(booking, now, expired);
  const reason = booking.status !== "PENDING_OWNER_CONFIRMATION" && booking.status !== "CONFIRMED" ? booking.cancellationReason : null;

  return (
    <SheetHeader className="gap-3 border-b border-border p-6 pr-12">
      <div>
        <BookingStatusBadge {...status} />
      </div>
      <SheetTitle className="font-sans text-lg font-semibold">
        {challenger} v {opponent}
      </SheetTitle>
      <SheetDescription className="tabular-nums">
        {formatAlgiersLongDate(booking.startAt)}, {formatAlgiersTime(booking.startAt)} to {formatAlgiersTime(booking.endAt)}.{" "}
        {booking.pitch?.name ?? "Pitch"}. {gameOptionLabel(booking.format, booking.durationMinutes)}. {formatDzd(booking.priceAmountMinor)}.
      </SheetDescription>
      {message && (
        <Alert role="note" className={cn(status.tone === "waiting" && !expired && "border-warning/40")}>
          <Info aria-hidden />
          <AlertDescription className="text-foreground">
            <p>{message}</p>
            {reason && <p className="text-muted-foreground">Reason given: {reason}</p>}
          </AlertDescription>
        </Alert>
      )}
    </SheetHeader>
  );
}
