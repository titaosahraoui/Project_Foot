import { useState } from "react";
import { TOURNAMENT_OFFER_HOURS, type TournamentProposal } from "@footconnect/shared";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { formatDzd } from "@/lib/formatMoney";
import { checkOffer, type OfferTerms, type OfferTotal } from "@/lib/tournamentProposals";
import { tournamentTerms } from "@/lib/tournaments";
import { ReviewStep } from "./ReviewStep";
import type { NewTournamentState } from "./useNewTournament";

const WORDS = {
  submit: "Send the offer",
  submitAnyway: "Send anyway",
  submitting: "Sending",
  wayOut: "Go back to change the times.",
};

interface OfferReviewStepProps {
  proposal: TournamentProposal;
  durationMinutes: number;
  /** As typed, in whole dinars. */
  price: string;
  onPrice: (price: string) => void;
  /** What the matches cost one by one. */
  total: OfferTotal;
  matches: NonNullable<NewTournamentState["matches"]>;
  tournament: NewTournamentState;
  pitchName: (pitchId: string) => string;
  onSend: (terms: OfferTerms) => void;
  onCancel: () => void;
  onBack: () => void;
}

/** Step 2 of an offer: one Price for everything, and what the Host will see. */
export function OfferReviewStep({ proposal, durationMinutes, price, onPrice, total, onSend, ...step }: OfferReviewStepProps) {
  const [tried, setTried] = useState(false);
  const { name, format, places, host } = proposal;
  const terms = checkOffer({ price, durationMinutes });
  const problem = tried && !terms;

  return (
    <ReviewStep
      {...step}
      facts={[
        ["Name", name],
        ["Host", host.displayName],
        ["Game", tournamentTerms({ format, durationMinutes, places })],
      ]}
      consequences={{
        title: "When you send it",
        lines: [
          `${host.displayName} has ${TOURNAMENT_OFFER_HOURS} hours to confirm or refuse. Until then every match holds its time, so Players can't book it.`,
          "If they confirm, it opens for entries. They choose the Entry Fee, the prize and the day entries close, and they answer the Teams.",
          "If they refuse or don't answer in time, the times are free again.",
          "You can withdraw the offer until they confirm.",
        ],
      }}
      words={WORDS}
      onSend={() => {
        setTried(true);
        if (terms) onSend(terms);
        else document.getElementById("offer-price")?.focus();
      }}
    >
      <Field data-invalid={problem}>
        <FieldLabel htmlFor="offer-price">Price for the whole tournament</FieldLabel>
        <InputGroup className="max-w-56">
          <InputGroupInput
            id="offer-price"
            inputMode="numeric"
            autoComplete="off"
            className="tabular-nums"
            value={price}
            onChange={(e) => onPrice(e.target.value)}
            // What was sent stays on screen until there is an answer: Try again sends it as it is.
            readOnly={step.tournament.isSending || step.tournament.isUnanswered}
            aria-invalid={problem}
            aria-describedby={problem ? "offer-price-help offer-price-error" : "offer-price-help"}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupText>DZD</InputGroupText>
          </InputGroupAddon>
        </InputGroup>
        <FieldDescription id="offer-price-help">
          {totalNote(total)} {host.displayName} pays you once, at the venue, whatever Teams enter.
        </FieldDescription>
        {problem && <FieldError id="offer-price-error">Enter the Price in whole dinars. It can be 0.</FieldError>}
      </Field>
    </ReviewStep>
  );
}

function totalNote({ amountMinor, without }: OfferTotal): string {
  if (amountMinor !== null) return `One by one, these matches cost ${formatDzd(amountMinor)}.`;
  return `There is no total to start from: ${new Intl.ListFormat("en-GB").format(without)} ${without.length === 1 ? "has" : "have"} no Game Option for these matches.`;
}
