import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatAlgiersMediumDate, getTodayBoundaries } from "@/lib/formatTime";
import { queryKeys } from "@/lib/queryKeys";
import { countDates, lastRepeatDay, nextWeeklyDate, weeklyTime } from "@/lib/weeklyBookings";
import { ExtendWeeklySheet } from "./ExtendWeeklySheet";

/** The Weekly Booking a date belongs to: when it repeats, how long it still runs, Extend and Stop. */
export function WeeklyBookingSection({ id, disabled, onStop }: { id: string; disabled: boolean; onStop: () => void }) {
  const [extending, setExtending] = useState(false);
  const { data: weekly, isError, refetch } = useQuery({ queryKey: queryKeys.weeklyBooking(id), queryFn: () => api.getWeeklyBooking(id) });
  const today = getTodayBoundaries().dateStr;

  return (
    <section aria-label="Weekly Booking" className="flex flex-col gap-3 rounded-lg border border-border p-4 text-sm">
      {weekly ? (
        <>
          <div>
            <h3 className="font-medium text-foreground">Weekly Booking, {weeklyTime(weekly)}</h3>
            <p className="text-muted-foreground tabular-nums">
              {weekly.stoppedAt
                ? `Stopped on ${formatAlgiersMediumDate(weekly.stoppedAt)}.`
                : `Until ${formatAlgiersMediumDate(weekly.endDay)}, ${weekly.datesLeft === 0 ? "no dates" : countDates(weekly.datesLeft)} left.`}
            </p>
          </div>
          {!weekly.stoppedAt && (
            <div className="flex gap-2">
              {/* Not once its customer is erased, nor when it already runs as far ahead as it can. */}
              {weekly.customerName !== null && nextWeeklyDate(weekly, today) <= lastRepeatDay(today) && (
                <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => setExtending(true)}>
                  Extend
                </Button>
              )}
              {weekly.datesLeft > 0 && (
                <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={onStop}>
                  Stop
                </Button>
              )}
            </div>
          )}
          {extending && <ExtendWeeklySheet weekly={weekly} onClose={() => setExtending(false)} />}
        </>
      ) : isError ? (
        <div className="flex items-center justify-between gap-3">
          The Weekly Booking could not be loaded.
          <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <Skeleton className="h-16" />
      )}
    </section>
  );
}
