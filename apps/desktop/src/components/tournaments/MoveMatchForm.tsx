import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BOOKING_MESSAGE_MAX_LENGTH, TOURNAMENT_MOVE_NOTICE_HOURS, type DirectBookingClash, type MoveTournamentMatchInput, type TournamentMatch } from "@footconnect/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { SheetFooter } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { algiersInstant } from "@/lib/formatTime";
import { readRefusedSchedule } from "@/lib/newTournament";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";
import { MatchObstacles } from "./MatchObstacles";
import { MatchTimeFields, MOVE_DAY_ID, typedMatchTime, type TypedMatchTime } from "./MatchTimeFields";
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
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const reasonField = useRef<HTMLTextAreaElement>(null);
  const pitchesQuery = useQuery({ queryKey: queryKeys.myPitches(), queryFn: () => api.getMyPitches() });
  const move = useTournamentCommand({
    run: (input: MoveTournamentMatchInput, key) => api.moveTournamentMatch(tournamentId, match.id, input, key),
    success: "The match is moved.",
    onSaved: onDone,
  });

  const startAt = to.day ? algiersInstant(to.day, to.time).toISOString() : null;
  // A match that lost its time can have the same one back.
  const isSameTime = match.holdsTime && to.pitchId === match.pitchId && startAt === match.startAt;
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
        if (!startAt || isSameTime) return document.getElementById(MOVE_DAY_ID)?.focus();
        if (!reason.trim()) return reasonField.current?.focus();
        move.mutate({ pitchId: to.pitchId, startAt, reason: reason.trim(), acceptWarnings: hasOnlyWarnings });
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
          <p className="text-sm text-muted-foreground">That is less than 24 hours away, so a Team that doesn&apos;t come keeps its reliability.</p>
        )}
        <Field data-invalid={tried && !reason.trim()}>
          <FieldLabel htmlFor="move-reason">Reason for the Teams</FieldLabel>
          <Textarea
            id="move-reason"
            ref={reasonField}
            rows={3}
            maxLength={BOOKING_MESSAGE_MAX_LENGTH}
            value={reason}
            aria-invalid={tried && !reason.trim()}
            aria-describedby={tried && !reason.trim() ? "move-reason-error" : undefined}
            onChange={(e) => setReason(e.target.value)}
          />
          {tried && !reason.trim() && <FieldError id="move-reason-error">Give a reason.</FieldError>}
        </Field>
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
