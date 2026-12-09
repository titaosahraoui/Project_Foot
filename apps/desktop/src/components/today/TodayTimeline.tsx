import { useQuery } from "@tanstack/react-query";
import type { BookingDetailDto, Pitch } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { PaymentStatusBadge } from "@/components/bookings/PaymentStatusBadge";
import { api } from "@/lib/api";
import { formatDzd } from "@/lib/formatMoney";
import { getFormatBadge } from "@/lib/formatPitch";
import { formatAlgiersTime, type DayBoundaries } from "@/lib/formatTime";
import { queryKeys } from "@/lib/queryKeys";

const SELECT_CLASS =
  "h-11 rounded-lg border border-input bg-card px-3 font-heading text-xs font-semibold text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

interface TodayTimelineProps {
  today: DayBoundaries;
  pitches: Pitch[];
  selectedPitchId: string | null;
  onSelectPitch: (pitchId: string | null) => void;
  onOpenBooking: (booking: BookingDetailDto) => void;
  /** Whether the action queue has any item: without any, the empty state says "All clear". */
  hasPendingActions: boolean;
}

/** One timeline of today's Bookings across the owner's Pitches, or one Pitch. */
export function TodayTimeline({ today, pitches, selectedPitchId, onSelectPitch, onOpenBooking, hasPendingActions }: TodayTimelineProps) {
  const { from, to, label } = today;

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.ownerTodayBookings(selectedPitchId, from, to),
    queryFn: () => api.getOwnerBookings({ page: 1, pageSize: 100, from, to, pitchId: selectedPitchId ?? undefined }),
  });
  const bookings = (data?.items ?? []) as BookingDetailDto[];

  return (
    <section aria-labelledby="today-timeline-heading" className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 md:p-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">Today's Operations</span>
            <span className="rounded bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">Africa/Algiers (UTC+1)</span>
          </div>
          <h2 id="today-timeline-heading" className="mt-0.5 font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            {label}
          </h2>
        </div>

        {pitches.length > 1 && (
          <div className="flex items-center gap-2">
            <label htmlFor="pitch-filter-select" className="sr-only">
              Filter by Pitch
            </label>
            <select
              id="pitch-filter-select"
              className={SELECT_CLASS}
              value={selectedPitchId ?? ""}
              onChange={(e) => onSelectPitch(e.target.value || null)}
            >
              <option value="">All Pitches ({pitches.length})</option>
              {pitches.map((pitch) => (
                <option key={pitch.id} value={pitch.id}>
                  {pitch.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-3 py-6" aria-busy="true" aria-label="Loading bookings">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-lg border border-border bg-muted" />
          ))}
        </div>
      ) : isError ? (
        <div role="alert" className="flex flex-col items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-6 text-center sm:flex-row sm:text-left">
          <div>
            <p className="text-sm font-semibold text-destructive">Failed to load today's bookings</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{error instanceof Error ? error.message : "Network error or API unreachable"}</p>
          </div>
          <Button type="button" variant="outline" size="lg" onClick={() => void refetch()}>
            Retry Request
          </Button>
        </div>
      ) : bookings.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border px-4 py-14 text-center">
          <div className="mb-4 flex size-16 items-center justify-center rounded-full bg-muted text-3xl" aria-hidden="true">
            📅
          </div>
          <h3 className="font-heading text-xl font-bold text-foreground">No Bookings Scheduled for Today</h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground md:text-sm">
            Your pitches currently have no bookings scheduled for today. When players confirm match challenges, their kickoff times, pitch assignments and payment details will appear here on your timeline.
          </p>
          {!hasPendingActions && (
            <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-success/20 bg-success/10 px-3 py-1 font-mono text-xs text-success">
              ✓ All clear — no pending operator actions
            </span>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between px-1 font-mono text-xs text-muted-foreground">
            <span>
              CHRONOLOGICAL TIMELINE ({bookings.length} BOOKING{bookings.length > 1 ? "S" : ""})
            </span>
            <span>ALGIERS LOCAL TIME</span>
          </div>
          <ul className="divide-y divide-border" aria-label="Today's bookings timeline">
            {bookings.map((booking) => (
              <TimelineRow key={booking.id} booking={booking} onOpen={() => onOpenBooking(booking)} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function TimelineRow({ booking, onOpen }: { booking: BookingDetailDto; onOpen: () => void }) {
  return (
    <li className="flex flex-col justify-between gap-4 rounded-lg px-3 py-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center">
      <div className="flex items-start gap-4 sm:items-center">
        <div className="min-w-[90px] rounded-lg border border-border bg-background px-3 py-2 text-center">
          <span className="block font-mono text-sm font-bold text-primary">{formatAlgiersTime(booking.startAt)}</span>
          <span className="block font-mono text-[11px] text-muted-foreground">{formatAlgiersTime(booking.endAt)}</span>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-heading text-base font-bold tracking-wide text-foreground md:text-lg">{booking.challengerTeam?.name ?? "Challenger Team"}</span>
            <span className="font-mono text-xs font-bold text-muted-foreground">vs</span>
            <span className="font-heading text-base font-bold tracking-wide text-foreground md:text-lg">{booking.opponentTeam?.name ?? "Opponent Team"}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">🏟️ {booking.pitch?.name ?? "Pitch"}</span>
            <span aria-hidden="true">•</span>
            <span className="rounded bg-muted px-2 py-0.5 font-mono text-[11px] font-bold text-primary uppercase">{getFormatBadge(booking.format)}</span>
            {booking.durationMinutes ? (
              <>
                <span aria-hidden="true">•</span>
                <span className="font-mono text-[11px]">⏱️ {booking.durationMinutes} min</span>
              </>
            ) : null}
            <span aria-hidden="true">•</span>
            <span className="font-mono text-xs font-bold text-success">{formatDzd(booking.priceAmountMinor)}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 self-end sm:self-center">
        {booking.status === "CONFIRMED" ? (
          <PaymentStatusBadge status={booking.paymentStatus} />
        ) : (
          <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 font-mono text-[11px] font-bold text-muted-foreground">
            {booking.status === "PENDING_OWNER_CONFIRMATION" ? "AWAITING YOUR CONFIRMATION" : booking.status.replace(/_/g, " ")}
          </span>
        )}
        <Button type="button" variant="outline" size="lg" className="font-heading text-xs font-bold tracking-wider uppercase" onClick={onOpen}>
          Booking Details →
        </Button>
      </div>
    </li>
  );
}
