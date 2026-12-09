import { PaymentStatusBadge } from "@/components/bookings/PaymentStatusBadge";
import { cn } from "@/lib/utils";
import { formatDzd } from "@/lib/formatMoney";
import { getFormatBadge } from "@/lib/formatPitch";
import { type PitchScheduleDay, type ScheduledBooking } from "@/lib/scheduleCalendar";

interface ScheduleDayColumnProps {
  day: PitchScheduleDay;
  isLoading: boolean;
  onSelectBooking: (booking: ScheduledBooking) => void;
}

/** One day of the week: its Operating Hours, Closures and Bookings. */
export function ScheduleDayColumn({ day, isLoading, onSelectBooking }: ScheduleDayColumnProps) {
  return (
    <section
      aria-label={day.fullLabel}
      className={cn(
        "flex min-h-[380px] flex-col rounded-xl border p-3 transition-colors",
        day.isToday ? "border-primary/40 bg-card" : "border-border bg-background hover:border-ring/40",
      )}
    >
      <div className="mb-2.5 flex flex-col gap-1 border-b border-border pb-2.5">
        <div className="flex items-center justify-between">
          <span className={cn("font-heading text-xs font-black tracking-wider uppercase", day.isToday ? "text-primary" : "text-foreground")}>
            {day.dayLabel}
          </span>
          {day.isToday && (
            <span className="rounded bg-primary px-1.5 py-0.5 font-mono text-[9px] font-bold text-primary-foreground">TODAY</span>
          )}
        </div>

        <div className="flex items-baseline justify-between">
          <span className="font-heading text-sm font-bold tracking-tight text-foreground">{day.dateLabel}</span>
          <span className="font-mono text-[10px] text-muted-foreground">
            {day.bookings.length} {day.bookings.length === 1 ? "booking" : "bookings"}
          </span>
        </div>

        <div className="mt-1 flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
          <span aria-hidden="true">⏰</span>
          <span className={day.isOpen ? "text-foreground/80" : "italic"}>{day.operatingHoursLabel}</span>
        </div>
      </div>

      {day.closures.length > 0 && (
        <ul className="mb-3 flex flex-col gap-1.5" aria-label="Closures">
          {day.closures.map((closure) => (
            <li key={closure.id} className="rounded-lg border border-destructive/30 bg-destructive/10 p-2">
              <div className="flex items-center gap-1.5 font-heading text-[10px] font-bold text-destructive">
                <span aria-hidden="true">🚫</span>
                <span>PITCH CLOSED</span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] font-semibold text-foreground">{closure.timeLabel}</div>
              {closure.reason && <p className="mt-0.5 line-clamp-2 text-[10px] text-muted-foreground italic">“{closure.reason}”</p>}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-1 flex-col gap-2 overflow-y-auto">
        {isLoading ? (
          <div className="flex flex-col gap-2 py-4" aria-busy="true" aria-label="Loading bookings">
            <div className="h-16 animate-pulse rounded-lg bg-muted" />
            <div className="h-16 animate-pulse rounded-lg bg-muted" />
          </div>
        ) : day.bookings.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-8 text-center">
            <span className="text-xl opacity-40" aria-hidden="true">
              ⚽
            </span>
            <span className="mt-1 font-mono text-[11px] text-muted-foreground italic">No bookings</span>
          </div>
        ) : (
          day.bookings.map((booking) => <ScheduleBookingCard key={booking.id} booking={booking} onSelect={onSelectBooking} />)
        )}
      </div>
    </section>
  );
}

function ScheduleBookingCard({ booking, onSelect }: { booking: ScheduledBooking; onSelect: (booking: ScheduledBooking) => void }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(booking)}
      className={cn(
        "w-full rounded-lg border p-2.5 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        booking.isPending ? "border-warning/40 bg-warning/5 hover:border-warning hover:bg-warning/10" : "border-success/30 bg-card hover:border-success hover:bg-muted",
      )}
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
        {booking.isPending ? (
          <span className="inline-flex items-center gap-1 rounded border border-warning/30 bg-warning/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-warning">
            <span className="size-1.5 animate-pulse rounded-full bg-warning" aria-hidden="true" />
            PENDING
          </span>
        ) : (
          <span className="inline-flex items-center rounded border border-success/30 bg-success/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-success">
            CONFIRMED
          </span>
        )}
        {booking.isConfirmed && <PaymentStatusBadge status={booking.paymentStatus} />}
      </div>

      <div className="flex items-baseline justify-between gap-1">
        <span className="font-mono text-xs font-bold tracking-tight text-foreground">{booking.timeRangeLabel}</span>
        {booking.format && <span className="font-mono text-[10px] font-semibold text-primary">{getFormatBadge(booking.format)}</span>}
      </div>

      <div className="mt-1 flex flex-col gap-0.5">
        <span className="truncate font-heading text-xs font-bold text-foreground">{booking.challengerTeamName}</span>
        <span className="truncate font-mono text-[10px] text-muted-foreground">vs {booking.opponentTeamName}</span>
      </div>

      <div className="mt-2 flex items-center justify-between border-t border-border pt-1.5 font-mono text-[10px]">
        <span className="text-muted-foreground">Price</span>
        <span className="font-bold text-foreground">{formatDzd(booking.priceAmountMinor)}</span>
      </div>
    </button>
  );
}
