import { formatDzd } from "@/lib/formatMoney";
import { formatAlgiersDateTime } from "@/lib/formatTime";
import type { TournamentDetails } from "@/lib/newTournament";
import { tournamentTerms } from "@/lib/tournaments";
import { ReviewStep } from "./ReviewStep";
import type { NewTournamentState } from "./useNewTournament";

const AFTER_PUBLISHING = {
  title: "When you publish",
  lines: [
    "Every match holds its time, the knockout included, so Players can't book it.",
    "Teams can ask to enter until entries close, and you accept or decline each one.",
    "The match length and the number of places can't change any more.",
    "The Format, Entry Fee and prize can't change once a Team has been accepted or has paid.",
  ],
};
const WORDS = {
  submit: "Publish tournament",
  submitAnyway: "Publish anyway",
  submitting: "Publishing",
  wayOut: "Go back to change the times or the day entries close.",
};

interface TournamentReviewStepProps {
  details: TournamentDetails;
  matches: NonNullable<NewTournamentState["matches"]>;
  tournament: NewTournamentState;
  pitchName: (pitchId: string) => string;
  onSend: () => void;
  onCancel: () => void;
  onBack: () => void;
}

/** Step 3 of a New tournament. */
export function TournamentReviewStep({ details, ...step }: TournamentReviewStepProps) {
  return (
    <ReviewStep
      {...step}
      facts={[
        ["Name", details.name],
        ["Game", tournamentTerms(details)],
        ["Entry Fee", details.entryFeeAmountMinor > 0 ? `${formatDzd(details.entryFeeAmountMinor)} for each Team, paid at the venue` : "Free"],
        ["Prize", details.prize],
        ["Note", details.note],
        ["Entries close", formatAlgiersDateTime(details.closesAt)],
      ]}
      consequences={AFTER_PUBLISHING}
      words={WORDS}
    />
  );
}
