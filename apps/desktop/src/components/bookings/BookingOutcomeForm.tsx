import { useState } from "react";
import type { BookingDetailDto, BookingTeamOutcomeType } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { OUTCOME_LABELS, outcomePlan } from "@/lib/bookingPresentation";

const NOTES_MAX = 500;

type Outcomes = { challenger: BookingTeamOutcomeType; opponent: BookingTeamOutcomeType };

interface BookingOutcomeFormProps {
  booking: BookingDetailDto;
  /** The owner may report now: the match has ended and nothing was reported yet. */
  canReport: boolean;
  isProcessing: boolean;
  onReport: (outcomes: Outcomes, notes: string) => void;
}

function teamName(booking: BookingDetailDto, teamId: string): string {
  return teamId === booking.challengerTeamId
    ? (booking.challengerTeam?.name ?? "Challenger Team")
    : (booking.opponentTeam?.name ?? "Opponent Team");
}

/** The outcome the owner reports for each Team, or the report already sent. */
export function BookingOutcomeForm({ booking, canReport, isProcessing, onReport }: BookingOutcomeFormProps) {
  const report = booking.outcomeReport;
  if (report) return <OutcomeSummary booking={booking} />;

  const plan = outcomePlan(booking);
  if (!canReport || plan.kind === "none") return null;
  return <OutcomeChoices booking={booking} plan={plan} isProcessing={isProcessing} onReport={onReport} />;
}

function OutcomeChoices({
  booking,
  plan,
  isProcessing,
  onReport,
}: {
  booking: BookingDetailDto;
  plan: Exclude<ReturnType<typeof outcomePlan>, { kind: "none" }>;
  isProcessing: boolean;
  onReport: (outcomes: Outcomes, notes: string) => void;
}) {
  const [chosen, setChosen] = useState<Partial<Outcomes>>({});
  const [notes, setNotes] = useState("");

  function fixed(teamId: string): BookingTeamOutcomeType {
    if (plan.kind === "choose") throw new Error("A chosen plan has no fixed outcomes.");
    return plan.outcomes.find((o) => o.teamId === teamId)?.type ?? "COMPLETED";
  }
  const outcomes: Partial<Outcomes> =
    plan.kind === "choose" ? chosen : { challenger: fixed(booking.challengerTeamId), opponent: fixed(booking.opponentTeamId) };
  const ready = !!outcomes.challenger && !!outcomes.opponent;

  return (
    <section aria-labelledby="booking-outcome-heading" className="space-y-3">
      <h3 id="booking-outcome-heading" className="text-sm font-semibold text-foreground">
        Outcome
      </h3>
      {plan.kind === "choose" &&
        (["challenger", "opponent"] as const).map((side) => {
          const teamId = side === "challenger" ? booking.challengerTeamId : booking.opponentTeamId;
          const labelId = `booking-outcome-${side}`;
          return (
            <div key={side} className="flex items-center justify-between gap-3">
              <span id={labelId} className="truncate text-sm text-foreground">
                {teamName(booking, teamId)}
              </span>
              <ToggleGroup
                variant="outline"
                aria-labelledby={labelId}
                value={chosen[side] ? [chosen[side]] : []}
                disabled={isProcessing}
                onValueChange={(group) => {
                  const next = group[0] as BookingTeamOutcomeType | undefined;
                  setChosen((current) => ({ ...current, [side]: next }));
                }}
              >
                {plan.choices.map((choice) => (
                  <ToggleGroupItem key={choice.value} value={choice.value} className="h-8 px-3 aria-pressed:border-primary aria-pressed:bg-primary/15 aria-pressed:text-foreground">
                    {choice.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          );
        })}
      {plan.kind === "owner-cancelled" && (
        <p className="text-sm text-muted-foreground">You cancelled this Booking, so neither Team&apos;s reliability changes.</p>
      )}
      {plan.kind === "late-team-cancellation" && (
        <p className="text-sm text-muted-foreground">
          {teamName(booking, plan.responsibleTeamId)} cancelled late.{" "}
          {teamName(booking, plan.responsibleTeamId === booking.challengerTeamId ? booking.opponentTeamId : booking.challengerTeamId)} counts
          as played.
        </p>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="booking-outcome-notes">
          Note for both Captains <span className="font-normal text-muted-foreground">Optional</span>
        </Label>
        <Textarea id="booking-outcome-notes" rows={2} maxLength={NOTES_MAX} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <Button
        type="button"
        disabled={!ready || isProcessing}
        onClick={() => {
          if (outcomes.challenger && outcomes.opponent) onReport({ challenger: outcomes.challenger, opponent: outcomes.opponent }, notes);
        }}
      >
        {isProcessing ? "Reporting…" : "Report outcome"}
      </Button>
    </section>
  );
}

function OutcomeSummary({ booking }: { booking: BookingDetailDto }) {
  const report = booking.outcomeReport!;
  return (
    <section aria-labelledby="booking-outcome-heading" className="space-y-2">
      <h3 id="booking-outcome-heading" className="text-sm font-semibold text-foreground">
        Outcome reported
      </h3>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {report.teamOutcomes?.map((outcome) => (
          <li key={outcome.id} className="space-y-1 p-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="truncate text-foreground">{teamName(booking, outcome.teamId)}</span>
              <span className="font-medium text-foreground">{OUTCOME_LABELS[outcome.type]}</span>
            </div>
            {outcome.dispute && <p className="text-xs text-destructive">Disputed: {outcome.dispute.reason}</p>}
          </li>
        ))}
      </ul>
      {report.notes && <p className="text-xs text-muted-foreground">Your note: {report.notes}</p>}
    </section>
  );
}
