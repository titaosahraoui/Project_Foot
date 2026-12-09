import { useState, type FormEvent } from "react";
import type { BookingDetailDto, BookingTeamOutcomeType } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { OUTCOME_OPTIONS } from "@/lib/bookingPresentation";
import { formatAlgiersDateTime } from "@/lib/formatTime";

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-xs text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

interface BookingOutcomeSectionProps {
  booking: BookingDetailDto;
  canReportOutcome: boolean;
  isProcessing: boolean;
  onReport: (outcomes: { challenger: BookingTeamOutcomeType; opponent: BookingTeamOutcomeType }, notes: string) => void;
}

/** The outcome report: the reliability rules, the original report when there is one, or the form to file it. */
export function BookingOutcomeSection({ booking, canReportOutcome, isProcessing, onReport }: BookingOutcomeSectionProps) {
  const [challenger, setChallenger] = useState<BookingTeamOutcomeType>("COMPLETED");
  const [opponent, setOpponent] = useState<BookingTeamOutcomeType>("COMPLETED");
  const [notes, setNotes] = useState("");
  const report = booking.outcomeReport;
  const challengerName = booking.challengerTeam?.name ?? "Challenger Team";
  const opponentName = booking.opponentTeam?.name ?? "Opponent Team";

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    onReport({ challenger, opponent }, notes);
  }

  return (
    <section className="space-y-4 border-t border-border pt-4" aria-labelledby="outcome-heading">
      <div className="flex items-center justify-between">
        <div>
          <span className="block font-mono text-xs tracking-wider text-muted-foreground uppercase">Reputation & Reliability</span>
          <h3 id="outcome-heading" className="font-heading text-lg font-bold text-foreground">
            Booking Outcome & Reliability
          </h3>
        </div>
        <span className="rounded border border-border bg-muted px-2.5 py-1 font-mono text-xs text-muted-foreground uppercase">
          {report ? "Reported" : canReportOutcome ? "Report Due" : "Not Available Yet"}
        </span>
      </div>

      <div className="space-y-2 rounded-xl border border-border bg-card p-4 text-xs">
        <span className="block font-mono text-[11px] font-semibold tracking-wider text-primary uppercase">Reliability System Rules</span>
        <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px] sm:grid-cols-4">
          <Rule tone="text-success" title="COMPLETED" text="+4 quarter-points (100%)" />
          <Rule tone="text-warning" title="LATE CANCEL" text="+1 quarter-point (25%)" />
          <Rule tone="text-destructive" title="NO SHOW" text="0 quarter-points (0%)" />
          <Rule tone="text-muted-foreground" title="OWNER CANCEL" text="Excluded (Neutral)" />
        </div>
      </div>

      {report ? (
        <div className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="font-mono text-xs text-muted-foreground uppercase">Original Report</span>
            <span className="font-mono text-xs text-muted-foreground">Reported {formatAlgiersDateTime(report.reportedAt)}</span>
          </div>
          {report.notes && (
            <div className="rounded border border-border bg-background p-2.5 text-xs">
              <span className="mb-0.5 block font-mono text-[10px] text-muted-foreground uppercase">Owner Notes:</span>
              <p className="text-foreground italic">&quot;{report.notes}&quot;</p>
            </div>
          )}
          <div className="space-y-2 pt-1">
            {report.teamOutcomes?.map((outcome) => (
              <div key={outcome.id} className="space-y-1 rounded-lg border border-border bg-background p-3">
                <div className="flex items-center justify-between">
                  <span className="font-heading text-sm font-bold text-foreground">
                    {outcome.teamId === booking.challengerTeamId ? challengerName : opponentName}
                  </span>
                  <span className="font-mono text-xs font-bold text-primary uppercase">{outcome.type}</span>
                </div>
                <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground">
                  <span>State: {outcome.state}</span>
                  <span>Deadline: {formatAlgiersDateTime(outcome.responseDeadline)}</span>
                </div>
                {outcome.dispute && (
                  <div className="mt-1 rounded border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive">
                    Dispute ({outcome.dispute.status}): &quot;{outcome.dispute.reason}&quot;
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : canReportOutcome ? (
        <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-border bg-card p-4">
          <span className="block font-heading text-sm font-bold text-foreground">Submit Match Outcome Report</span>
          <OutcomeSelect id="challenger-outcome" label={`${challengerName} Outcome`} value={challenger} onChange={setChallenger} />
          <OutcomeSelect id="opponent-outcome" label={`${opponentName} Outcome`} value={opponent} onChange={setOpponent} />
          <div className="space-y-1">
            <Label htmlFor="outcome-notes">Report Notes (Optional, max 500 chars)</Label>
            <Textarea
              id="outcome-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="e.g. Fixture played in full with good sportsmanship."
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={isProcessing}>
              {isProcessing ? "Submitting…" : "Submit Outcome Report"}
            </Button>
          </div>
        </form>
      ) : null}
    </section>
  );
}

function Rule({ tone, title, text }: { tone: string; title: string; text: string }) {
  return (
    <div className="rounded border border-border bg-background p-2">
      <span className={`block font-bold ${tone}`}>{title}</span>
      <span className="text-muted-foreground">{text}</span>
    </div>
  );
}

function OutcomeSelect(props: {
  id: string;
  label: string;
  value: BookingTeamOutcomeType;
  onChange: (value: BookingTeamOutcomeType) => void;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={props.id}>{props.label}</Label>
      <select id={props.id} className={SELECT_CLASS} value={props.value} onChange={(e) => props.onChange(e.target.value as BookingTeamOutcomeType)}>
        {OUTCOME_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
