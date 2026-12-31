import { useQuery } from "@tanstack/react-query";
import { CircleSlash, TriangleAlert } from "lucide-react";
import type { DirectBookingClash, PitchDetail, TournamentSchedule } from "@footconnect/shared";
import { useClashCopy } from "@/components/bookings/useClashCopy";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { CLASH_KINDS } from "@/lib/directBookings";
import { formatAlgiersDateTime } from "@/lib/formatTime";
import { obstacleCopy, tournamentWarningCopy, type ScheduleObstacles } from "@/lib/newTournament";
import { queryKeys } from "@/lib/queryKeys";
import { matchTeams } from "@/lib/tournaments";
import { cn } from "@/lib/utils";

type CheckedMatch = TournamentSchedule["matches"][number];

/** What stands in the way of one match: what has the time, and what the owner should know. */
export function MatchObstacles({ match, onOpenClash, className }: { match: CheckedMatch; onOpenClash: (clash: DirectBookingClash) => void; className?: string }) {
  const isClear = match.clashes.length + match.warnings.length === 0;
  const { data: pitch } = useQuery({ queryKey: queryKeys.pitch(match.pitchId), queryFn: () => api.getPitch(match.pitchId), enabled: !isClear });
  if (isClear) return null;
  return (
    <ul className={cn("flex flex-col gap-1.5", className)}>
      {match.clashes.map((clash) => (
        <ClashLine key={clash.id} clash={clash} pitch={pitch} onOpen={() => onOpenClash(clash)} />
      ))}
      {match.warnings.map((warning) => (
        <li key={warning} className="flex items-start gap-2 text-muted-foreground">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          {tournamentWarningCopy(warning, pitch?.bufferMinutes)}
        </li>
      ))}
    </ul>
  );
}

function ClashLine({ clash, pitch, onOpen }: { clash: DirectBookingClash; pitch: PitchDetail | undefined; onOpen: () => void }) {
  const { what, wayOut, action } = useClashCopy(clash, pitch);
  return (
    <li className="flex items-start gap-2 text-foreground">
      <CircleSlash aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
      <span className="min-w-0 flex-1 break-words">
        {what} <span className="text-muted-foreground">{wayOut}</span>
      </span>
      {/* The Closures are on another page, and leaving would lose the tournament. */}
      {action && clash.kind !== "CLOSURE" && (
        <Button type="button" variant="link" className="h-auto shrink-0 p-0" onClick={onOpen}>
          {action}
        </Button>
      )}
    </li>
  );
}

interface ObstacleSummaryProps {
  obstacles: ScheduleObstacles;
  pitchName: (pitchId: string) => string;
  /** What the Host can do about them. */
  advice: string;
  /** Goes to a match in the list. */
  onGoTo?: (number: number) => void;
}

/** Every match with something in its way, together, so that none is missed further down the list. */
export function ObstacleSummary({ obstacles, pitchName, advice, onGoTo }: ObstacleSummaryProps) {
  const title = obstacleCopy(obstacles);
  if (!title) return null;
  const { clashing, warned } = obstacles;
  const matches = [...clashing, ...warned.filter((match) => !clashing.includes(match))];
  return (
    <Alert id="tournament-obstacles" tabIndex={-1} className="border-warning/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      <TriangleAlert aria-hidden className="text-warning!" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p>{advice}</p>
        <ul className="mt-2 flex flex-col gap-1">
          {matches.map((match) => {
            const name = `${formatAlgiersDateTime(match.startAt)}, ${matchTeams(match)}`;
            const why = [
              ...match.clashes.map((clash) => `${CLASH_KINDS[clash.kind]} at the same time`),
              ...match.warnings.map((warning) => tournamentWarningCopy(warning, undefined)),
            ];
            return (
              <li key={match.number} className="tabular-nums">
                {onGoTo ? (
                  <Button type="button" variant="link" className="h-auto p-0 text-foreground" onClick={() => onGoTo(match.number)}>
                    {name}
                  </Button>
                ) : (
                  <span className="text-foreground">{name}</span>
                )}
                , {pitchName(match.pitchId)}: {why.join(", ")}
              </li>
            );
          })}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
