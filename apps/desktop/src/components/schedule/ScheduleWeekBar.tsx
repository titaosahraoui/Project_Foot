import { Button } from "@/components/ui/button";
import type { PitchWeekScheduleTotals } from "@/lib/scheduleCalendar";

/** Where the focus goes when a match has moved to another week or Pitch. */
export const WEEK_HEADING_ID = "schedule-week";

interface ScheduleWeekBarProps {
  weekLabel: string;
  /** 0 is this week, -1 the previous one, +1 the next. */
  weekOffset: number;
  onWeekOffsetChange: (weekOffset: number) => void;
  totals: PitchWeekScheduleTotals;
}

/** Week navigation with a "This Week" reset, and the week's totals. */
export function ScheduleWeekBar({ weekLabel, weekOffset, onWeekOffsetChange, totals }: ScheduleWeekBarProps) {
  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-4 md:p-5 lg:flex-row lg:items-center">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-1">
          <Button type="button" variant="ghost" size="sm" aria-label="Previous week" onClick={() => onWeekOffsetChange(weekOffset - 1)}>
            ← Prev
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={weekOffset === 0} onClick={() => onWeekOffsetChange(0)}>
            This Week
          </Button>
          <Button type="button" variant="ghost" size="sm" aria-label="Next week" onClick={() => onWeekOffsetChange(weekOffset + 1)}>
            Next →
          </Button>
        </div>
        <h2 id={WEEK_HEADING_ID} tabIndex={-1} className="font-heading text-base font-bold tracking-wide text-foreground outline-none">{weekLabel}</h2>
      </div>

      <div className="flex flex-wrap items-center gap-3 font-mono text-xs" aria-label="Week totals">
        <span className="flex items-center gap-1.5 rounded-lg border border-border bg-muted px-3 py-1.5">
          <span className="text-muted-foreground">Total:</span>
          <span className="font-bold text-foreground">{totals.totalBookings}</span>
        </span>
        <span className="flex items-center gap-1.5 rounded-lg border border-success/20 bg-success/10 px-3 py-1.5 font-bold text-success">
          <span className="size-2 rounded-full bg-success" aria-hidden="true" />
          {totals.confirmedBookings} Confirmed
        </span>
        <span className="flex items-center gap-1.5 rounded-lg border border-warning/20 bg-warning/10 px-3 py-1.5 font-bold text-warning">
          <span className="size-2 animate-pulse rounded-full bg-warning" aria-hidden="true" />
          {totals.pendingBookings} Pending
        </span>
        {totals.directBookings > 0 && (
          <span className="flex items-center gap-1.5 rounded-lg border border-info/20 bg-info/10 px-3 py-1.5 font-bold text-info">
            <span className="size-2 rounded-full bg-info" aria-hidden="true" />
            {totals.directBookings} Direct
          </span>
        )}
        {totals.tournamentMatches > 0 && (
          <span className="flex items-center gap-1.5 rounded-lg border border-tournament/20 bg-tournament/10 px-3 py-1.5 font-bold text-tournament">
            <span className="size-2 rounded-full bg-tournament" aria-hidden="true" />
            {totals.tournamentMatches} Tournament
          </span>
        )}
        {totals.heldMatches > 0 && (
          <span className="flex items-center gap-1.5 rounded-lg border border-dashed border-tournament/40 px-3 py-1.5 font-bold text-tournament">
            <span className="size-2 rounded-full border border-tournament" aria-hidden="true" />
            {totals.heldMatches} Held
          </span>
        )}
        {totals.totalClosures > 0 && (
          <span className="flex items-center gap-1.5 rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-1.5 font-bold text-destructive">
            <span aria-hidden="true">🚫</span>
            {totals.totalClosures} Closures
          </span>
        )}
      </div>
    </div>
  );
}
