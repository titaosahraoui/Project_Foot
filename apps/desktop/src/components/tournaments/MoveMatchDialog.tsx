import { useState } from "react";
import { tournamentStageName, type Pitch, type TournamentSchedule } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { algiersInstant } from "@/lib/formatTime";
import type { MatchTime } from "@/lib/newTournament";
import { matchTeams } from "@/lib/tournaments";
import { MatchTimeFields, MOVE_DAY_ID, typedMatchTime } from "./MatchTimeFields";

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
  const [to, setTo] = useState(() => typedMatchTime(match));
  const [tried, setTried] = useState(false);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent finalFocus={() => document.getElementById(moveButtonId(match.number))}>
        <DialogHeader>
          <DialogTitle className="font-sans">
            Move match {match.number}, {matchTeams(match)}
          </DialogTitle>
          <DialogDescription>{tournamentStageName(match)}. Nothing is booked until you publish.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            // A dialog's submit also reaches the forms around it in React's tree.
            e.stopPropagation();
            setTried(true);
            if (!to.day) return document.getElementById(MOVE_DAY_ID)?.focus();
            onMove({ pitchId: to.pitchId, startAt: algiersInstant(to.day, to.time).toISOString() });
            onClose();
          }}
        >
          <FieldGroup>
            <MatchTimeFields value={to} onChange={setTo} pitches={pitches} isDayMissing={tried && !to.day} />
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
