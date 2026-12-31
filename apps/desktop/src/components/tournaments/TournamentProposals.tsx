import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { TOURNAMENT_PROPOSAL_HOURS, type TournamentProposal } from "@footconnect/shared";
import { useBookingPanels } from "@/components/bookings/BookingPanels";
import { AreaError } from "@/components/layout/AreaError";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/api";
import { responseCountdown } from "@/lib/bookingPresentation";
import { formatAlgiersDateTime } from "@/lib/formatTime";
import { useCommandKeys } from "@/lib/idempotency";
import { proposalsToAnswer } from "@/lib/tournamentProposals";
import { proposalsQuery } from "@/lib/tournamentQueries";
import { useNow } from "@/lib/useNow";
import { cn } from "@/lib/utils";
import { CommandDialog } from "./CommandDialog";
import { ProposalFacts } from "./ProposalFacts";
import { ReasonField, useReason } from "./ReasonField";

const HEADING_ID = "tournament-proposals";

/** The tournaments that Players want to host on the owner's Pitches: those to answer first, then the offers a Host has to answer. */
export function TournamentProposals() {
  const now = useNow();
  const { hasDirectBookings } = useBookingPanels();
  const query = useQuery({ ...proposalsQuery, enabled: hasDirectBookings });
  const [open, setOpen] = useState<{ command: "decline" | "withdraw"; proposal: TournamentProposal } | null>(null);

  const all = query.data ?? [];
  const toAnswer = proposalsToAnswer(all);
  const offered = all.filter(({ status }) => status === "OFFERED");
  if (all.length === 0 && !query.isError) return null;

  // The last one leaves with its section, so the focus goes to the Booking requests below.
  const dialog = { onClose: () => setOpen(null), focusAfter: all.length > 1 || open?.command === "withdraw" ? HEADING_ID : "booking-requests" };
  return (
    <section aria-labelledby={HEADING_ID} className="flex w-full max-w-5xl flex-col gap-3 p-4 pb-0 md:p-8 md:pb-0">
      <h2 id={HEADING_ID} tabIndex={-1} className="text-base font-semibold text-foreground outline-none">
        Tournament proposals
      </h2>
      {query.isError && <AreaError message="Tournament proposals could not be loaded." onAction={() => void query.refetch()} />}
      <ul className="flex flex-col gap-3">
        {[...toAnswer, ...offered].map((proposal) => (
          <li key={proposal.id} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 md:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h3 className="min-w-0 text-base font-semibold break-words text-foreground">{proposal.name}</h3>
              <Waiting proposal={proposal} now={now} />
            </div>
            <ProposalFacts proposal={proposal} className="rounded-none border-0 p-0" />
            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
              {proposal.status === "OFFERED" ? (
                <Button type="button" variant="outline" aria-label={`Withdraw the offer for ${proposal.name}`} onClick={() => setOpen({ command: "withdraw", proposal })}>
                  Withdraw the offer
                </Button>
              ) : (
                <>
                  <Button type="button" variant="outline" aria-label={`Decline ${proposal.name}`} onClick={() => setOpen({ command: "decline", proposal })}>
                    Decline
                  </Button>
                  <Link to="/requests/$id/offer" params={{ id: proposal.id }} aria-label={`Make an offer for ${proposal.name}`} className={buttonVariants()}>
                    Make an offer
                  </Link>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      {open?.command === "decline" && <DeclineDialog proposal={open.proposal} {...dialog} />}
      {open?.command === "withdraw" && <WithdrawDialog proposal={open.proposal} {...dialog} />}
    </section>
  );
}

/** Who has to answer, and until when. */
function Waiting({ proposal: { status, respondBy }, now }: { proposal: TournamentProposal; now: Date }) {
  if (!respondBy) return null;
  if (status === "OFFERED") return <Badge variant="outline">Waiting for the Host until {formatAlgiersDateTime(respondBy)}</Badge>;
  const { label, tone } = responseCountdown(respondBy, now);
  return (
    <Badge variant="outline" className={cn("tabular-nums", tone === "normal" ? "border-primary/40 text-primary" : tone === "urgent" ? "border-warning/40 text-warning" : "border-destructive/40 text-destructive")}>
      {label}
    </Badge>
  );
}

interface ProposalDialogProps {
  proposal: TournamentProposal;
  focusAfter: string;
  onClose: () => void;
}

function DeclineDialog({ proposal: { id, name, host }, ...dialog }: ProposalDialogProps) {
  const { keyFor } = useCommandKeys();
  const reason = useReason();
  return (
    <CommandDialog
      title={`Decline ${name}?`}
      description={`This can't be undone. ${host.displayName} gets your reason, and can propose another tournament.`}
      keep="Keep the proposal"
      submit="Decline the proposal"
      submitting="Declining"
      isDestructive
      success={`${name} is declined.`}
      prepare={reason.check}
      run={async () => void (await api.declineTournamentProposal(id, { reason: reason.text }, keyFor(`decline:${reason.text}`)))}
      {...dialog}
    >
      <ReasonField label={`Reason for ${host.displayName}`} {...reason.field} />
    </CommandDialog>
  );
}

function WithdrawDialog({ proposal: { id, name, host }, ...dialog }: ProposalDialogProps) {
  const { keyFor } = useCommandKeys();
  return (
    <CommandDialog
      title={`Withdraw your offer for ${name}?`}
      changes={[
        "Its times on your Pitches are free again.",
        `The proposal waits for your answer again, for ${TOURNAMENT_PROPOSAL_HOURS / 24} days.`,
        `${host.displayName} doesn't get a message. In the app, they see that there's no offer any more.`,
      ]}
      keep="Keep the offer"
      submit="Withdraw the offer"
      submitting="Withdrawing"
      isDestructive
      success={`Your offer for ${name} is withdrawn.`}
      run={async () => void (await api.withdrawTournamentOffer(id, keyFor("withdraw")))}
      {...dialog}
    />
  );
}
