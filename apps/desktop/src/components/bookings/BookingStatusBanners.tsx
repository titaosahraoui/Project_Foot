import type { BookingDetailDto } from "@footconnect/shared";
import { formatAlgiersDateTime } from "@/lib/formatTime";

function Reason({ children }: { children: string }) {
  return <div className="rounded border border-border bg-background p-2.5 text-xs text-foreground italic">&quot;{children}&quot;</div>;
}

/** The notice that explains why a Booking is no longer live: expired, cancelled or declined. */
export function BookingStatusBanners({ booking }: { booking: BookingDetailDto }) {
  switch (booking.status) {
    case "EXPIRED":
      return (
        <div className="space-y-1 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-destructive">
          <span className="block text-sm font-bold">Request Expired</span>
          <p className="text-xs text-muted-foreground">
            This booking request expired at {formatAlgiersDateTime(booking.ownerResponseDeadline)} because it was not confirmed before the
            deadline. The pitch slot has been released back to available inventory.
          </p>
        </div>
      );
    case "CANCELLED_BY_OWNER":
      return (
        <div className="space-y-2 rounded-xl border border-border-strong bg-card p-4 text-muted-foreground">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-foreground">Cancelled by Pitch Owner</span>
            <span className="rounded border border-success/30 bg-success/10 px-2 py-0.5 font-mono text-[10px] text-success">RELIABILITY NEUTRAL</span>
          </div>
          {booking.cancellationReason && <Reason>{booking.cancellationReason}</Reason>}
          <p className="text-[11px]">
            Owner cancellation never penalises either team. It is excluded from reliability calculations and standings for both teams.
          </p>
        </div>
      );
    case "CANCELLED_BY_TEAM":
      return (
        <div className="space-y-2 rounded-xl border border-warning/40 bg-warning/15 p-4 text-warning">
          <span className="block text-sm font-bold">Cancelled by Team</span>
          {booking.cancellationReason && <Reason>{booking.cancellationReason}</Reason>}
          {booking.isLateCancellation && (
            <p className="font-mono text-[11px] text-destructive">Late cancellation (&lt; 6 hours before match start).</p>
          )}
        </div>
      );
    case "DECLINED":
      return (
        <div className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-destructive">
          <span className="block text-sm font-bold">Booking Declined</span>
          {booking.cancellationReason && <Reason>{`Reason: ${booking.cancellationReason}`}</Reason>}
        </div>
      );
    default:
      return null;
  }
}
