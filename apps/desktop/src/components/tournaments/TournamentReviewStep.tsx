import { useEffect, useState } from "react";
import type { DirectBookingClash } from "@footconnect/shared";
import { ClashSheet } from "@/components/bookings/DirectBookingSheet";
import { AreaError } from "@/components/layout/AreaError";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatDzd } from "@/lib/formatMoney";
import { formatAlgiersDate, formatAlgiersDateTime } from "@/lib/formatTime";
import type { TournamentDetails } from "@/lib/newTournament";
import { countOf, tournamentDates, tournamentTerms } from "@/lib/tournaments";
import { Facts } from "./Facts";
import { MatchDays, PlacesNote } from "./MatchDays";
import { MatchObstacles, ObstacleSummary } from "./MatchObstacles";
import type { NewTournamentState } from "./useNewTournament";
import { WizardFooter } from "./WizardFooter";

interface TournamentReviewStepProps {
  details: TournamentDetails;
  matches: NonNullable<NewTournamentState["matches"]>;
  tournament: NewTournamentState;
  pitchName: (pitchId: string) => string;
  onCancel: () => void;
  onBack: () => void;
}

/** Step 3: everything the Teams will see, what stands in the way, and what can't change once it's published. */
export function TournamentReviewStep({ details, matches, tournament, pitchName, onCancel, onBack }: TournamentReviewStepProps) {
  const [clash, setClash] = useState<DirectBookingClash | null>(null);
  const { obstacles, problem, publishError, isPublishing, isUnanswered } = tournament;
  const hasClash = obstacles !== null && obstacles.clashing.length > 0;
  const hasWarning = obstacles !== null && obstacles.warned.length > 0;
  const pitches = [...new Set(matches.map((match) => match.pitchId))].map(pitchName);
  const { startAt, endAt } = tournamentDates(matches);

  useEffect(() => {
    if (publishError) document.getElementById("tournament-publish-error")?.focus();
  }, [publishError]);

  function publish() {
    if (problem) return document.getElementById("tournament-problem")?.focus();
    if (hasClash && !isUnanswered) return document.getElementById("tournament-obstacles")?.focus();
    tournament.publish(details);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-4xl flex-col gap-6">
        {publishError && (
          <Alert id="tournament-publish-error" tabIndex={-1} variant="destructive" className="focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <AlertDescription>{publishError}</AlertDescription>
          </Alert>
        )}
        {problem && (
          <Alert id="tournament-problem" tabIndex={-1} variant="destructive" className="focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <AlertDescription>{problem}. Go back to change the times or the day entries close.</AlertDescription>
          </Alert>
        )}
        {tournament.checkFailed && <AreaError message="The calendar could not be checked." onAction={tournament.checkAgain} />}
        {obstacles && (
          <ObstacleSummary
            obstacles={obstacles}
            pitchName={pitchName}
            advice={hasClash ? "Go back to move the matches that clash, or free their times." : "Choose Publish anyway to keep these times, or go back to move the matches."}
          />
        )}

        <Facts
          items={[
            ["Name", details.name],
            ["Game", tournamentTerms(details)],
            ["Entry Fee", details.entryFeeAmountMinor > 0 ? `${formatDzd(details.entryFeeAmountMinor)} for each Team, paid at the venue` : "Free"],
            ["Prize", details.prize],
            ["Note", details.note],
            ["Entries close", formatAlgiersDateTime(details.closesAt)],
            ["Matches", `${countOf(matches.length, "match", "matches")}, ${formatAlgiersDate(startAt)} to ${formatAlgiersDate(endAt)}`],
            ["Pitches", pitches.join(", ")],
          ]}
        />

        <section aria-labelledby="tournament-after" className="flex flex-col gap-2 text-sm">
          <h3 id="tournament-after" className="text-base font-semibold text-foreground">
            When you publish
          </h3>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
            <li>Every match holds its time, the knockout included, so Players can't book it.</li>
            <li>Teams can ask to enter until entries close, and you accept or decline each one.</li>
            <li>The match length and the number of places can't change any more.</li>
            <li>The Format, Entry Fee and prize can't change once a Team has been accepted or has paid.</li>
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
          {isPublishing ? "Publishing" : tournament.isChecking ? "Checking the calendar" : ""}
        </p>
        <Button type="button" variant="outline" className="h-10" aria-disabled={isPublishing} onClick={() => !isPublishing && onCancel()}>
          Cancel
        </Button>
        <Button type="button" variant="outline" className="h-10" aria-disabled={isPublishing} onClick={() => !isPublishing && onBack()}>
          Back
        </Button>
        <Button type="button" className="h-10" aria-disabled={isPublishing} onClick={publish}>
          {isUnanswered ? "Try again" : hasWarning && !hasClash ? "Publish anyway" : "Publish tournament"}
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
