import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { TOURNAMENT_MOVE_NOTICE_HOURS, type DirectBookingClash, type MoveTournamentMatchInput, type TournamentMatch } from "@footconnect/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { SheetFooter } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import { algiersInstant } from "@/lib/formatTime";
import { readRefusedSchedule } from "@/lib/newTournament";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";
import { MatchObstacles } from "./MatchObstacles";
import { MatchTimeFields, MOVE_DAY_ID, typedMatchTime, type TypedMatchTime } from "./MatchTimeFields";
import { ReasonField, useReason } from "./ReasonField";
import { useTournamentCommand } from "./useTournamentCommand";

interface MoveMatchFormProps {
  tournamentId: string;
  match: TournamentMatch;
  now: Date;
  onOpenClash: (clash: DirectBookingClash) => void;
  onDone: () => void;
}

/** Another time or Pitch for a match of a published tournament, with a reason for its Teams. */
export function MoveMatchForm({ tournamentId, match, now, onOpenClash, onDone }: MoveMatchFormProps) {
  const [to, setTo] = useState(() => typedMatchTime(match));
  const reason = useReason();
  const [tried, setTried] = useState(false);
  const pitchesQuery = useQuery({ queryKey: queryKeys.myPitches(), queryFn: () => api.getMyPitches() });
  const move = useTournamentCommand({
    run: (input: MoveTournamentMatchInput, key) => api.moveTournamentMatch(tournamentId, match.id, input, key),
    success: "The match is moved.",
    onSaved: onDone,
  });

  const startAt = to.day ? algiersInstant(to.day, to.time).toISOString() : null;
  // A match that lost its time can have the same one back.
  const isSameTime = match.hasTime && to.pitchId === match.pitchId && startAt === match.startAt;
  const isShortNotice = startAt !== null && Date.parse(startAt) > now.getTime() && Date.parse(startAt) - now.getTime() < TOURNAMENT_MOVE_NOTICE_HOURS * 3_600_000;
  const refused = readRefusedSchedule(move.error)?.matches[0];
  const hasOnlyWarnings = refused !== undefined && refused.clashes.length === 0;

  function changeTime(next: TypedMatchTime) {
    // What was in the way, and "Move anyway", belong to the time they were about.
    move.reset();
    setTo(next);
  }

  return (
    <form
      noValidate
      aria-label="Move match"
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (move.isPending) return;
        setTried(true);
        const hasReason = reason.check();
        if (!startAt || isSameTime) return document.getElementById(MOVE_DAY_ID)?.focus();
        if (!hasReason) return;
        move.mutate({ pitchId: to.pitchId, startAt, reason: reason.text, acceptWarnings: hasOnlyWarnings });
      }}
    >
      <FieldGroup className="flex-1 overflow-y-auto p-6">
        <MatchTimeFields value={to} onChange={changeTime} pitches={pitchesQuery.data ?? []} isDayMissing={tried && !to.day} />
        {tried && isSameTime && (
          <p role="alert" className="text-sm text-destructive">
            The match is at this time already. Choose another time or Pitch.
          </p>
        )}
        {isShortNotice && (
          <p className="text-sm text-muted-foreground">That is less than {TOURNAMENT_MOVE_NOTICE_HOURS} hours away, so a Team that doesn&apos;t come keeps its reliability.</p>
        )}
        <ReasonField label="Reason for the Teams" {...reason.field} />
      </FieldGroup>
      {/* Beside the button, so that it's seen in a low window too. */}
      {move.isError && (
        <div className="border-t border-border px-4 pt-4">
          {refused ? (
            <Alert role="alert" className="border-warning/40">
              <AlertDescription>
                <MatchObstacles match={refused} onOpenClash={onOpenClash} />
              </AlertDescription>
            </Alert>
          ) : (
            <Alert variant="destructive">
              <AlertDescription>{move.error.message || "The match could not be moved. Try again."}</AlertDescription>
            </Alert>
          )}
        </div>
      )}
      <SheetFooter className={cn("flex-row justify-end gap-2 p-4", !move.isError && "border-t border-border")}>
        <Button type="button" variant="outline" aria-disabled={move.isPending} onClick={() => !move.isPending && onDone()}>
          Keep the time
        </Button>
        <Button type="submit" aria-disabled={move.isPending}>
          {move.isPending ? "Moving" : hasOnlyWarnings ? "Move anyway" : "Move match"}
        </Button>
      </SheetFooter>
    </form>
  );
}
