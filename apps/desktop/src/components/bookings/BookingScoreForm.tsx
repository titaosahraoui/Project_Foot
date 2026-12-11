import { useState } from "react";
import type { BookingDetailDto } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { ScoreStepper } from "@/components/matches/ScoreStepper";

interface BookingScoreFormProps {
  booking: BookingDetailDto;
  isProcessing: boolean;
  onSubmit: (homeScore: number, awayScore: number) => void;
}

/** The owner's score for the match: the challenger plays at home. */
export function BookingScoreForm({ booking, isProcessing, onSubmit }: BookingScoreFormProps) {
  const [home, setHome] = useState(0);
  const [away, setAway] = useState(0);
  return (
    <form
      aria-labelledby="booking-score-heading"
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(home, away);
      }}
    >
      <h3 id="booking-score-heading" className="text-sm font-semibold text-foreground">
        Score
      </h3>
      <div className="grid gap-3">
        <ScoreStepper teamName={booking.challengerTeam?.name ?? "Challenger Team"} side="HOME" value={home} disabled={isProcessing} onChange={setHome} />
        <ScoreStepper teamName={booking.opponentTeam?.name ?? "Opponent Team"} side="AWAY" value={away} disabled={isProcessing} onChange={setAway} />
      </div>
      <Button type="submit" disabled={isProcessing}>
        {isProcessing ? "Sending…" : "Submit score"}
      </Button>
    </form>
  );
}
