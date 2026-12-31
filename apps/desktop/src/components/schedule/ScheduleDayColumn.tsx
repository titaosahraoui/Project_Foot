import type { DirectBooking } from "@footconnect/shared";
import { Link } from "@tanstack/react-router";
import { Phone, Trophy } from "lucide-react";
import { PaymentStatusBadge } from "@/components/bookings/PaymentStatusBadge";
import { WeeklyIcon } from "@/components/bookings/WeeklyIcon";
import { cn } from "@/lib/utils";
import { customerLabel } from "@/lib/directBookings";
import { formatDzd } from "@/lib/formatMoney";
import { getFormatBadge } from "@/lib/formatPitch";
import { formatAlgiersTime } from "@/lib/formatTime";
import { type PitchScheduleDay, type ScheduledBooking } from "@/lib/scheduleCalendar";
import { matchName, scoreLabel, type HostedMatch } from "@/lib/tournamentMatches";
import type { HeldMatch } from "@/lib/tournamentProposals";

interface ScheduleDayColumnProps {
  day: PitchScheduleDay;
  isLoading: boolean;
  onSelectBooking: (booking: ScheduledBooking) => void;
  onSelectDirect: (booking: DirectBooking) => void;
  onSelectMatch: (match: HostedMatch) => void;
}

/** One day of the week: its Operating Hours, Closures, Bookings, Direct Bookings, tournament matches and the times offers hold. */
export function ScheduleDayColumn({ day, isLoading, onSelectBooking, onSelectDirect, onSelectMatch }: ScheduleDayColumnProps) {
  const cards = [
    ...day.bookings.map((b) => ({ startAt: b.startAt, card: <ScheduleBookingCard key={b.id} booking={b} onSelect={onSelectBooking} /> })),
    ...day.directBookings.map((b) => ({ startAt: b.startAt, card: <ScheduleDirectCard key={b.id} booking={b} onSelect={onSelectDirect} /> })),
    ...day.tournamentMatches.map((m) => ({ startAt: m.startAt, card: <ScheduleMatchCard key={m.id} item={m} onSelect={onSelectMatch} /> })),
    ...day.heldMatches.map((m) => ({ startAt: m.startAt, card: <ScheduleHeldCard key={m.id} item={m} /> })),
  ].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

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
            {day.totalBookingsCount} {day.totalBookingsCount === 1 ? "booking" : "bookings"}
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
        ) : cards.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-8 text-center">
            <span className="text-xl opacity-40" aria-hidden="true">
              ⚽
            </span>
            <span className="mt-1 font-mono text-[11px] text-muted-foreground italic">No bookings</span>
          </div>
        ) : (
          cards.map(({ card }) => card)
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

function ScheduleDirectCard({ booking, onSelect }: { booking: DirectBooking; onSelect: (booking: DirectBooking) => void }) {
  const didNotCome = booking.status === "DID_NOT_COME";
  return (
    <button
      type="button"
      onClick={() => onSelect(booking)}
      className={cn(
        "w-full rounded-lg border p-2.5 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        didNotCome ? "border-border bg-background hover:bg-muted" : "border-info/40 bg-info/5 hover:border-info hover:bg-info/10",
      )}
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold",
            didNotCome ? "border-border text-muted-foreground" : "border-info/30 bg-info/20 text-info",
          )}
        >
          <Phone aria-hidden="true" className="size-2.5" />
          {didNotCome ? "DIRECT, DIDN'T COME" : "DIRECT"}
        </span>
        <PaymentStatusBadge status={booking.paymentStatus} />
      </div>

      <div className="flex items-baseline justify-between gap-1">
        <span className="font-mono text-xs font-bold tracking-tight text-foreground">
          {formatAlgiersTime(booking.startAt)} – {formatAlgiersTime(booking.endAt)}
        </span>
        {booking.format && <span className="font-mono text-[10px] font-semibold text-primary">{getFormatBadge(booking.format)}</span>}
      </div>

      <span className="mt-1 flex items-center gap-1 font-heading text-xs font-bold text-foreground">
        <span className="truncate">{customerLabel(booking)}</span>
        {booking.weeklyBookingId && <WeeklyIcon className="size-3 text-info" />}
      </span>

      <div className="mt-2 flex items-center justify-between border-t border-border pt-1.5 font-mono text-[10px]">
        <span className="text-muted-foreground">Price</span>
        <span className="font-bold text-foreground">{formatDzd(booking.priceAmountMinor)}</span>
      </div>
    </button>
  );
}

/** A time that an offer holds. It opens the offer, among the Requests. */
function ScheduleHeldCard({ item: { startAt, endAt, title, proposal } }: { item: HeldMatch }) {
  return (
    <Link
      to="/requests"
      className="block w-full rounded-lg border border-dashed border-tournament/50 p-2.5 text-left transition-colors hover:border-tournament hover:bg-tournament/10 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="mb-1.5 inline-flex items-center gap-1 rounded border border-dashed border-tournament/50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-tournament">
        <Trophy aria-hidden="true" className="size-2.5 shrink-0" />
        HELD FOR AN OFFER
      </span>
      <div className="flex items-baseline justify-between gap-1">
        <span className="font-mono text-xs font-bold tracking-tight text-foreground">
          {formatAlgiersTime(startAt)} – {formatAlgiersTime(endAt)}
        </span>
        <span className="font-mono text-[10px] font-semibold text-primary">{getFormatBadge(proposal.format)}</span>
      </div>
      <div className="mt-1 flex flex-col gap-0.5">
        <span className="font-heading text-xs font-bold break-words text-foreground">{title}</span>
        <span className="font-mono text-[10px] break-words text-muted-foreground">{proposal.name}</span>
      </div>
    </Link>
  );
}

function ScheduleMatchCard({ item, onSelect }: { item: HostedMatch; onSelect: (match: HostedMatch) => void }) {
  const { title, match, tournament } = item;
  const name = matchName(match, tournament.matches);
  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      className="w-full rounded-lg border border-tournament/40 bg-tournament/5 p-2.5 text-left transition-colors hover:border-tournament hover:bg-tournament/10 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="mb-1.5 inline-flex items-center gap-1 rounded border border-tournament/30 bg-tournament/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-tournament">
        <Trophy aria-hidden="true" className="size-2.5" />
        TOURNAMENT
      </span>

      <div className="flex items-baseline justify-between gap-1">
        <span className="font-mono text-xs font-bold tracking-tight text-foreground">
          {formatAlgiersTime(item.startAt)} – {formatAlgiersTime(item.endAt)}
        </span>
        <span className="font-mono text-[10px] font-semibold text-primary">{getFormatBadge(tournament.format)}</span>
      </div>

      <div className="mt-1 flex flex-col gap-0.5">
        <span className="font-heading text-xs font-bold break-words text-foreground">{title}</span>
        {match.score && <span className="font-mono text-[10px] font-bold text-foreground">{scoreLabel(match.score)}</span>}
        <span className="font-mono text-[10px] break-words text-muted-foreground">
          {tournament.name}
          {name !== title && `, ${name}`}
        </span>
      </div>
    </button>
  );
}
