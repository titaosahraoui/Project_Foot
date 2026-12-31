import { useEffect, useState, type ReactNode } from "react";
import type { DirectBookingClash } from "@footconnect/shared";
import { ClashSheet } from "@/components/bookings/DirectBookingSheet";
import { AreaError } from "@/components/layout/AreaError";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatAlgiersDate } from "@/lib/formatTime";
import { countOf, tournamentDates } from "@/lib/tournaments";
import { Facts, type Fact } from "./Facts";
import { MatchDays, PlacesNote } from "./MatchDays";
import { MatchObstacles, ObstacleSummary } from "./MatchObstacles";
import type { NewTournamentState } from "./useNewTournament";
import { WizardFooter } from "./WizardFooter";

interface ReviewStepProps {
  matches: NonNullable<NewTournamentState["matches"]>;
  tournament: NewTournamentState;
  pitchName: (pitchId: string) => string;
  facts: readonly Fact[];
  /** What is still to fill in, above the facts. */
  children?: ReactNode;
  /** What sending it changes, one line for each thing. */
  consequences: { title: string; lines: readonly string[] };
  words: { submit: string; submitAnyway: string; submitting: string; /** How to get past times that can't be a tournament. */ wayOut: string };
  /** Only called when nothing stands in the way. */
  onSend: () => void;
  onCancel: () => void;
  onBack: () => void;
}

/** The last step: everything the others will see, what stands in the way, and what can't change once it's sent. */
export function ReviewStep({ matches, tournament, pitchName, facts, children, consequences, words, onSend, onCancel, onBack }: ReviewStepProps) {
  const [clash, setClash] = useState<DirectBookingClash | null>(null);
  const { obstacles, problem, sendError, isSending, isUnanswered } = tournament;
  const hasClash = obstacles !== null && obstacles.clashing.length > 0;
  const hasWarning = obstacles !== null && obstacles.warned.length > 0;
  const pitches = [...new Set(matches.map((match) => match.pitchId))].map(pitchName);
  const { startAt, endAt } = tournamentDates(matches);

  useEffect(() => {
    if (sendError) document.getElementById("tournament-send-error")?.focus();
  }, [sendError]);

  function send() {
    if (problem) return document.getElementById("tournament-problem")?.focus();
    if (hasClash && !isUnanswered) return document.getElementById("tournament-obstacles")?.focus();
    onSend();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-4xl flex-col gap-6">
        {sendError && (
          <Alert id="tournament-send-error" tabIndex={-1} variant="destructive" className="focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <AlertDescription>{sendError}</AlertDescription>
          </Alert>
        )}
        {problem && (
          <Alert id="tournament-problem" tabIndex={-1} variant="destructive" className="focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <AlertDescription>{problem}. {words.wayOut}</AlertDescription>
          </Alert>
        )}
        {tournament.checkFailed && <AreaError message="The calendar could not be checked." onAction={tournament.checkAgain} />}
        {obstacles && (
          <ObstacleSummary
            obstacles={obstacles}
            pitchName={pitchName}
            advice={hasClash ? "Go back to move the matches that clash, or free their times." : `Choose ${words.submitAnyway} to keep these times, or go back to move the matches.`}
          />
        )}

        {children}

        <Facts
          items={[
            ...facts,
            ["Matches", `${countOf(matches.length, "match", "matches")}, ${formatAlgiersDate(startAt)} to ${formatAlgiersDate(endAt)}`],
            ["Pitches", pitches.join(", ")],
          ]}
        />

        <section aria-labelledby="tournament-after" className="flex flex-col gap-2 text-sm">
          <h3 id="tournament-after" className="text-base font-semibold text-foreground">
            {consequences.title}
          </h3>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
            {consequences.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="tournament-matches" className="flex flex-col gap-4">
          <h3 id="tournament-matches" className="text-base font-semibold text-foreground">
            Every match
          </h3>
          <PlacesNote />
          <MatchDays matches={matches} pitchName={pitchName} below={(match) => obstacles && <MatchObstacles match={match} onOpenClash={setClash} />} />
        </section>
      </div>

      <WizardFooter>
        <p role="status" className="mr-auto self-center text-sm text-muted-foreground">
          {isSending ? words.submitting : tournament.isChecking ? "Checking the calendar" : ""}
        </p>
        <Button type="button" variant="outline" className="h-10" aria-disabled={isSending} onClick={() => !isSending && onCancel()}>
          Cancel
        </Button>
        <Button type="button" variant="outline" className="h-10" aria-disabled={isSending} onClick={() => !isSending && onBack()}>
          Back
        </Button>
        <Button type="button" className="h-10" aria-disabled={isSending} onClick={send}>
          {isUnanswered ? "Try again" : hasWarning && !hasClash ? words.submitAnyway : words.submit}
        </Button>
      </WizardFooter>

      {clash && (
        <ClashSheet
          clash={clash}
          onClose={() => {
            setClash(null);
            tournament.checkAgain();
          }}
        />
      )}
    </div>
  );
}
