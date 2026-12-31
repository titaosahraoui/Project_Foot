import { useState, type ReactNode } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { toast } from "sonner";
import type { PitchDetail, TournamentProposal } from "@footconnect/shared";
import { DiscardChangesDialog } from "@/components/forms/DiscardChangesDialog";
import { AreaError } from "@/components/layout/AreaError";
import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { MatchLengthField } from "@/components/tournaments/MatchLengthField";
import { OfferReviewStep } from "@/components/tournaments/OfferReviewStep";
import { ProposalFacts } from "@/components/tournaments/ProposalFacts";
import { TournamentScheduleStep } from "@/components/tournaments/TournamentScheduleStep";
import { useNewTournament } from "@/components/tournaments/useNewTournament";
import { WizardStep } from "@/components/tournaments/WizardStep";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatAlgiersDateTime } from "@/lib/formatTime";
import { LIVE_REFRESH_MS } from "@/lib/liveRefresh";
import { queryKeys } from "@/lib/queryKeys";
import { answeredCopy, earliestClosing, offerCloses, offerForm, offerStartNote, offerTotal, pitchesInCity, type OfferTerms } from "@/lib/tournamentProposals";
import { useNow } from "@/lib/useNow";

/** An offer for a Player's tournament, in two steps: a time for every match, then the Price. */
export function TournamentOfferView() {
  const { id } = useParams({ from: "/_authenticated/requests/$id/offer" });
  // The Host can take the proposal back at any time, and an offer whose answer got lost shows here too.
  const proposalQuery = useQuery({ queryKey: queryKeys.tournamentProposal(id), queryFn: () => api.getTournamentProposal(id), refetchInterval: LIVE_REFRESH_MS });
  const pitchesQuery = useQuery({ queryKey: queryKeys.myPitches(), queryFn: () => api.getMyPitches() });
  const proposal = proposalQuery.data;
  const inCity = proposal ? pitchesInCity(pitchesQuery.data ?? [], proposal.city) : [];
  // Their Game Options give the Price to start from.
  const detailQueries = useQueries({ queries: inCity.map((pitch) => ({ queryKey: queryKeys.pitch(pitch.id), queryFn: () => api.getPitch(pitch.id) })) });
  const pitches = detailQueries.flatMap((query) => query.data ?? []);
  const queries = [proposalQuery, pitchesQuery, ...detailQueries];

  let body: ReactNode;
  if (proposal && proposal.status !== "PROPOSED") body = <Answered proposal={proposal} />;
  else if (proposal && pitchesQuery.data && pitches.length === inCity.length) body = <Offer key={proposal.id} proposal={proposal} pitches={pitches} />;
  else if (queries.some((query) => query.isError)) {
    body = (
      <div className="flex flex-col gap-6">
        <AreaError
          message={queries.find((query) => query.error)?.error?.message || "This proposal could not be loaded."}
          onAction={() => void Promise.all(queries.filter((query) => query.isError).map((query) => query.refetch()))}
        />
        <Link to="/requests" className={buttonVariants({ variant: "outline", className: "w-fit" })}>
          Back to Requests
        </Link>
      </div>
    );
  } else body = <Skeleton className="h-96 max-w-2xl rounded-xl" />;

  return (
    // What gets the focus scrolls clear of the page header and of the step's buttons, which both stay in view.
    <OwnerShell mainClassName="flex flex-col scroll-pt-28 scroll-pb-24" busy={queries.some((query) => query.isLoading)}>
      <PageHeader title={proposal ? `Offer for ${proposal.name}` : "Make an offer"} breadcrumb={[{ label: "Requests", to: "/requests" }, { label: "Make an offer" }]} />
      <div className="w-full flex-1 p-4 pb-0 md:p-6 md:pb-0">{body}</div>
    </OwnerShell>
  );
}

/** Nothing is left to offer: it has an offer, or it's over. */
function Answered({ proposal }: { proposal: TournamentProposal }) {
  const { title, detail } = answeredCopy(proposal);
  return (
    <Empty className="border border-border">
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{detail}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {proposal.status === "CONFIRMED" ? (
          <Link to="/tournaments/$id" params={{ id: proposal.id }} className={buttonVariants()}>
            Open the tournament
          </Link>
        ) : (
          <Link to="/requests" className={buttonVariants()}>
            Back to Requests
          </Link>
        )}
      </EmptyContent>
    </Empty>
  );
}

const STEPS = ["The schedule", "The Price"];
const WORDS = {
  unanswered: "FootConnect didn't answer, so the offer may be sent already. Try again: it's never sent twice.",
  calendarChanged: "Nothing was sent, because the calendar changed. Look at the matches again.",
  failed: "The offer could not be sent. Try again.",
};

function Offer({ proposal, pitches }: { proposal: TournamentProposal; pitches: readonly PitchDetail[] }) {
  const navigate = useNavigate();
  const [initial] = useState(() => offerForm(proposal, pitches, new Date()));
  const [edited, setForm] = useState(initial);
  // The time the Host has starts when the offer is sent, so the earliest match moves on while the owner works on it.
  const now = useNow();
  const form = { ...edited, ...offerCloses(now) };
  /** Null until the owner types one: it then follows the matches. */
  const [typedPrice, setTypedPrice] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const { host, name } = proposal;
  const tournament = useNewTournament<OfferTerms, TournamentProposal>(form, {
    send: (input, idempotencyKey) => api.offerTournament(proposal.id, input, idempotencyKey),
    onSent: ({ respondBy }) => {
      toast.success(`${host.displayName} has your offer for ${name}${respondBy ? `, and can answer until ${formatAlgiersDateTime(respondBy)}` : ""}.`);
      void navigate({ to: "/requests" });
    },
    closesAt: earliestClosing(now),
    words: WORDS,
  });
  const { matches } = tournament;
  const total = offerTotal(matches ?? [], pitches, form);
  const price = typedPrice ?? (total.amountMinor === null ? "" : String(total.amountMinor / 100));
  const pitchName = (id: string) => pitches.find((pitch) => pitch.id === id)?.name ?? "A Pitch";

  function goTo(next: number) {
    tournament.resetSending();
    setStep(next);
  }
  function cancel() {
    if (!matches && typedPrice === null && JSON.stringify(edited) === JSON.stringify(initial)) void navigate({ to: "/requests" });
    else setConfirmDiscard(true);
  }
  const update = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));

  return (
    <WizardStep titles={STEPS} step={step} firstField="tournament-duration">
      {step === 0 && (
        <>
          <ProposalFacts proposal={proposal} className="max-w-2xl" />
          <TournamentScheduleStep
            form={form}
            onChange={update}
            pitches={pitches}
            pitchName={pitchName}
            tournament={tournament}
            startNote={offerStartNote(form)}
            onCancel={cancel}
            onNext={() => goTo(1)}
          >
            <MatchLengthField className="w-44" value={form.durationMinutes} onChange={(durationMinutes) => update({ durationMinutes })} />
          </TournamentScheduleStep>
        </>
      )}
      {step === 1 && matches && (
        <OfferReviewStep
          proposal={proposal}
          durationMinutes={form.durationMinutes}
          price={price}
          onPrice={setTypedPrice}
          total={total}
          matches={matches}
          tournament={tournament}
          pitchName={pitchName}
          onSend={(terms) => tournament.send(terms)}
          onCancel={cancel}
          onBack={() => goTo(0)}
        />
      )}
      <DiscardChangesDialog
        open={confirmDiscard}
        title="Discard this offer?"
        onKeepEditing={() => setConfirmDiscard(false)}
        onDiscard={() => {
          setConfirmDiscard(false);
          void navigate({ to: "/requests" });
        }}
      />
    </WizardStep>
  );
}
