import { NumberTile } from "@/components/layout/NumberTile";
import { formatDzd } from "@/lib/formatMoney";
import { formatAlgiersTime } from "@/lib/formatTime";
import { dueLabel, summarizeNeedsAction, type NeedsActionData } from "@/lib/needsAction";
import { summarizeToday, type TodayBooking } from "@/lib/todaySummary";
import { useNow } from "@/lib/useNow";
import { cn } from "@/lib/utils";

interface TodayNumbersProps {
  bookings: readonly TodayBooking[];
  dateStr: string;
  /** Null while it loads or when it failed: its tile says so, the others still show. */
  needsData: NeedsActionData | null;
  needsFailed: boolean;
}

/** The day at a glance: Bookings, the next kick-off, money taken at the venue and what needs the owner. */
export function TodayNumbers({ bookings, dateStr, needsData, needsFailed }: TodayNumbersProps) {
  const now = useNow();
  const needs = needsData && summarizeNeedsAction(needsData, now);
  const summary = summarizeToday(bookings, dateStr, now);
  const paidPercent = summary.expectedMinor > 0 ? Math.round((summary.paidMinor / summary.expectedMinor) * 100) : 0;
  const first = needs?.items.find((item) => item.deadline);
  const firstDue = first?.deadline ? dueLabel(first.deadline, now) : null;

  return (
    <section aria-label="Today's numbers" className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      <NumberTile label="Bookings today" value={summary.bookings}>
        <span className="text-xs text-muted-foreground">
          {summary.confirmed} confirmed, {summary.waiting} waiting for you
          {summary.direct > 0 && `, ${summary.direct} direct`}
          {summary.tournament > 0 && `, ${summary.tournament} tournament`}
        </span>
      </NumberTile>

      <NumberTile label="Next kick-off" value={summary.nextKickoff ? formatAlgiersTime(summary.nextKickoff.startAt) : "None"}>
        <span className="truncate text-xs text-muted-foreground">
          {summary.nextKickoff ? `at ${summary.nextKickoff.pitchName}` : "No more kick-offs today"}
        </span>
      </NumberTile>

      <NumberTile label="Paid at the venue" value={formatDzd(summary.paidMinor)}>
        <div
          role="meter"
          aria-label="Paid at the venue"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={paidPercent}
          aria-valuetext={`${paidPercent}% of the money expected`}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-primary" style={{ width: `${paidPercent}%` }} />
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">of {formatDzd(summary.expectedMinor)} expected</span>
      </NumberTile>

      <NumberTile label="Needs your action" value={needs ? needs.total : needsFailed ? "Unavailable" : "Loading"}>
        <span className={cn("text-xs", firstDue?.urgent ? "text-destructive" : "text-muted-foreground")}>
          {!needs
            ? needsFailed
              ? "See the panel to retry"
              : "Checking what is due"
            : firstDue
              ? `First: ${firstDue.text.charAt(0).toLowerCase()}${firstDue.text.slice(1)}`
              : "Nothing due"}
        </span>
      </NumberTile>
    </section>
  );
}
