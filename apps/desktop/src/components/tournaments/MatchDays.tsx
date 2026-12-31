import type { ReactNode } from "react";
import { tournamentStageName, type TournamentMatch } from "@footconnect/shared";
import { formatAlgiersLongDate, formatAlgiersTime } from "@/lib/formatTime";
import { matchesByDay, matchTeams } from "@/lib/tournaments";

type DayMatch = Pick<TournamentMatch, "number" | "stage" | "group" | "home" | "away" | "pitchId" | "startAt"> & Partial<Pick<TournamentMatch, "homeTeam" | "awayTeam">>;

interface MatchDaysProps<T extends DayMatch> {
  matches: readonly T[];
  pitchName: (pitchId: string) => string;
  /** What can be done with a match, at the right of its row. */
  action?: (match: T) => ReactNode;
  /** What the owner should know about a match, under its row. */
  below?: (match: T) => ReactNode;
}

/** A tournament's matches by day, in the order they are played. */
export function MatchDays<T extends DayMatch>({ matches, pitchName, action, below }: MatchDaysProps<T>) {
  return (
    <div className="flex flex-col gap-5">
      {matchesByDay(matches).map(({ day, matches: ofDay }) => (
        <section key={day} aria-labelledby={`matches-${day}`} className="flex flex-col gap-2">
          <h3 id={`matches-${day}`} className="text-sm font-semibold text-foreground">
            {formatAlgiersLongDate(`${day}T12:00:00+01:00`)}
          </h3>
          <ol className="divide-y divide-border rounded-lg border border-border bg-card">
            {ofDay.map((match) => (
              <li key={match.number} className="flex flex-col gap-2 px-4 py-2.5 text-sm">
                <div className="flex min-h-8 items-center gap-4">
                  <span className="w-12 shrink-0 font-medium text-foreground tabular-nums">{formatAlgiersTime(match.startAt)}</span>
                  <span className="min-w-0 flex-1 break-words text-foreground">{matchTeams(match)}</span>
                  <span className="w-44 shrink-0 text-muted-foreground tabular-nums">
                    Match {match.number}, {tournamentStageName(match)}
                  </span>
                  <span className="w-40 shrink-0 truncate text-muted-foreground">{pitchName(match.pitchId)}</span>
                  {action?.(match)}
                </div>
                {below?.(match)}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/** What "A1" and "Winner of 13" mean, for a list of matches whose Teams aren't all known. */
export function PlacesNote({ isDrawn = false }: { isDrawn?: boolean }) {
  return (
    <p className="text-sm text-muted-foreground">
      {isDrawn
        ? "After the groups, A1 is the Team that finishes first in group A."
        : "A1 to A4 are the places in group A, and the draw decides which Team takes each. After the groups, A1 is the Team that finishes first in group A."}
    </p>
  );
}
