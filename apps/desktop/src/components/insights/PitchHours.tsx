import { useState, type KeyboardEvent } from "react";
import type { InsightsHour } from "@footconnect/shared";
import { hourLabel, moveInHours, weekHours, type HourPosition } from "@/lib/insights";
import { DAYS_OF_WEEK } from "@/lib/operatingHours";
import { cn } from "@/lib/utils";

/** The share of lime in a full cell, low enough that its percentage stays easy to read. */
const FULL_SHADE = 35;

interface PitchHoursProps {
  hours: readonly InsightsHour[];
  /** Why the Pitches shown can't reach 100%, when one has a Buffer. */
  bufferNote: string | null;
}

/**
 * Occupancy for each hour of the week. Every cell shows its percentage, and the shade only helps. It is one
 * Tab stop: the arrow keys move between the hours, and the line above the table says the hour in full.
 */
export function PitchHours({ hours, bufferNote }: PitchHoursProps) {
  const rows = weekHours(hours);
  const [tabStop, setTabStop] = useState<HourPosition>({ row: 0, day: 0 });
  const [hasFocus, setHasFocus] = useState(false);
  const [pointed, setPointed] = useState<HourPosition | null>(null);

  // Another period can have fewer rows.
  const stop = { row: Math.min(tabStop.row, rows.length - 1), day: tabStop.day };
  const shown = pointed ?? (hasFocus ? stop : null);
  const shownRow = shown && rows[shown.row];

  function onKeyDown(event: KeyboardEvent<HTMLTableElement>) {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const next = moveInHours(stop, event.key, rows.length);
    if (!next) return;
    event.preventDefault();
    event.currentTarget.querySelector<HTMLElement>(`[data-hour="${next.row}-${next.day}"]`)?.focus();
  }

  return (
    <section aria-labelledby="pitch-hours-heading" className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <h2 id="pitch-hours-heading" className="text-base font-semibold text-foreground">
        When your Pitches are full
      </h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No open hours in this period. Set Operating Hours to see how full they are.</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground tabular-nums">
            {shown && shownRow ? hourLabel(shown.day, shownRow.time, shownRow.cells[shown.day] ?? null) : "Point at an hour, or move with the arrow keys, to see it in full."}
          </p>
          <table
            role="grid"
            aria-labelledby="pitch-hours-heading"
            aria-describedby="pitch-hours-notes"
            className="w-full table-fixed border-separate border-spacing-0.5 text-sm tabular-nums"
            onKeyDown={onKeyDown}
            onFocus={() => setHasFocus(true)}
            onBlur={() => setHasFocus(false)}
            onMouseLeave={() => setPointed(null)}
          >
            <thead>
              <tr>
                <td className="w-14" />
                {DAYS_OF_WEEK.map((day) => (
                  <th key={day} scope="col" className="h-8 text-center font-medium text-muted-foreground">
                    <span aria-hidden>{day.slice(0, 3)}</span>
                    <span className="sr-only">{day}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ hour, time, cells }, row) => (
                <tr key={hour}>
                  <th scope="row" className="pr-2 text-right font-medium text-muted-foreground">
                    {time}
                  </th>
                  {cells.map((cell, day) => (
                    <td
                      key={day}
                      data-hour={`${row}-${day}`}
                      tabIndex={row === stop.row && day === stop.day ? 0 : -1}
                      aria-label={hourLabel(day, time, cell)}
                      onFocus={() => {
                        setTabStop({ row, day });
                        setPointed(null); // The arrow keys win over a pointer left on the table.
                      }}
                      onMouseEnter={() => setPointed({ row, day })}
                      className={cn(
                        "h-9 rounded-sm text-center outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        cell && "text-foreground hover:ring-1 hover:ring-border-strong",
                      )}
                      style={cell ? { backgroundColor: `color-mix(in srgb, var(--primary) ${((cell.percent ?? 0) * FULL_SHADE) / 100}%, var(--muted))` } : undefined}
                    >
                      {cell && (cell.percent === null ? "–" : `${cell.percent}%`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <p id="pitch-hours-notes" className="text-xs text-muted-foreground">
        Based on your current Operating Hours. Only time that has passed counts.{bufferNote && ` ${bufferNote}`}
      </p>
    </section>
  );
}
