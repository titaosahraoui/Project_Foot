import { useState } from "react";
import type { Pitch, TournamentSchedule } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { algiersInstant, HALF_HOURS, utcIsoToAlgiersLocal } from "@/lib/formatTime";
import type { MatchTime } from "@/lib/newTournament";
import { matchTeams, stageLabel } from "@/lib/tournaments";
import { DayInput } from "./DayInput";

interface MoveMatchDialogProps {
  match: TournamentSchedule["matches"][number];
  /** All of the owner's Pitches, also those the times weren't proposed for. */
  pitches: readonly Pick<Pitch, "id" | "name">[];
  onMove: (time: MatchTime) => void;
  onClose: () => void;
}

/** The button that opens it, wherever the match has gone in the list since. */
export const moveButtonId = (number: number) => `move-match-${number}`;

/** Another Pitch, day or kick-off for one match, before publishing. The calendar is checked again after it. */
export function MoveMatchDialog({ match, pitches, onMove, onClose }: MoveMatchDialogProps) {
  const [pitchId, setPitchId] = useState(match.pitchId);
  const [{ dateStr, timeStr }, setTime] = useState(() => utcIsoToAlgiersLocal(match.startAt));
  const [tried, setTried] = useState(false);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent finalFocus={() => document.getElementById(moveButtonId(match.number))}>
        <DialogHeader>
          <DialogTitle className="font-sans">
            Move match {match.number}, {matchTeams(match)}
          </DialogTitle>
          <DialogDescription>{stageLabel(match)}. Nothing is booked until you publish.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            // A dialog's submit also reaches the forms around it in React's tree.
            e.stopPropagation();
            setTried(true);
            if (!dateStr) return document.getElementById("move-day")?.focus();
            onMove({ pitchId, startAt: algiersInstant(dateStr, timeStr).toISOString() });
            onClose();
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="move-pitch">Pitch</FieldLabel>
              <NativeSelect id="move-pitch" className="w-full" value={pitchId} onChange={(e) => setPitchId(e.target.value)}>
                {pitches.map((pitch) => (
                  <NativeSelectOption key={pitch.id} value={pitch.id}>
                    {pitch.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field data-invalid={tried && !dateStr}>
                <FieldLabel htmlFor="move-day">Day</FieldLabel>
                <DayInput
                  id="move-day"
                  value={dateStr}
                  aria-invalid={tried && !dateStr}
                  aria-describedby="move-day-help"
                  onChange={(day) => setTime({ dateStr: day, timeStr })}
                />
                {tried && !dateStr && <FieldError>Choose a day.</FieldError>}
              </Field>
              <Field>
                <FieldLabel htmlFor="move-time">Kick-off</FieldLabel>
                <NativeSelect id="move-time" className="w-full tabular-nums" value={timeStr} onChange={(e) => setTime({ dateStr, timeStr: e.target.value })}>
                  {HALF_HOURS.map((time) => (
                    <NativeSelectOption key={time} value={time}>
                      {time}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            </div>
            <FieldDescription id="move-day-help">After midnight, choose the next day. Until 06:00 the match still counts with the evening before.</FieldDescription>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Keep the time
            </Button>
            <Button type="submit">Move match</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
