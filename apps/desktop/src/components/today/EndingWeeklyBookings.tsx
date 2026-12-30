import { useState } from "react";
import type { WeeklyBooking } from "@footconnect/shared";
import { ExtendWeeklySheet } from "@/components/bookings/ExtendWeeklySheet";
import { Button } from "@/components/ui/button";
import { formatAlgiersMediumDate, getTodayBoundaries } from "@/lib/formatTime";
import { canExtend, weeklyEnding } from "@/lib/weeklyBookings";

/** Weekly Bookings with three dates or fewer left, each with Extend while it can go further. Not shown when there are none. */
export function EndingWeeklyBookings({ items, pitchName }: { items: readonly WeeklyBooking[]; pitchName: (pitchId: string) => string }) {
  // Kept here, not in the row: a refresh may take the row away while its panel is open.
  const [extending, setExtending] = useState<WeeklyBooking | null>(null);
  const today = getTodayBoundaries().dateStr;
  return (
    <>
      {items.length > 0 && (
        <section aria-labelledby="ending-weekly-heading" className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
          <h2 id="ending-weekly-heading" className="text-base font-semibold text-foreground">
            Weekly Bookings ending
          </h2>
          <ul className="divide-y divide-border">
            {items.map((weekly) => (
              <li key={weekly.id} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0 text-sm">
                  <p className="break-words text-foreground">{weeklyEnding(weekly)}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {pitchName(weekly.pitchId)}, until {formatAlgiersMediumDate(weekly.endDay)}
                  </p>
                </div>
                {canExtend(weekly, today) && (
                  <Button type="button" size="sm" variant="outline" aria-label={`Extend ${weeklyEnding(weekly)}`} onClick={() => setExtending(weekly)}>
                    Extend
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {extending && <ExtendWeeklySheet weekly={extending} onClose={() => setExtending(null)} />}
    </>
  );
}
