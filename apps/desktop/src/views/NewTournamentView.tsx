import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import type { Pitch, Tournament } from "@footconnect/shared";
import { DiscardChangesDialog } from "@/components/forms/DiscardChangesDialog";
import { AreaError } from "@/components/layout/AreaError";
import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { TournamentDetailsStep } from "@/components/tournaments/TournamentDetailsStep";
import { TournamentReviewStep } from "@/components/tournaments/TournamentReviewStep";
import { TournamentScheduleStep } from "@/components/tournaments/TournamentScheduleStep";
import { useNewTournament } from "@/components/tournaments/useNewTournament";
import { WizardStep } from "@/components/tournaments/WizardStep";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatAlgiersDateTime } from "@/lib/formatTime";
import { checkDetails, newTournamentForm, type TournamentDetails } from "@/lib/newTournament";
import { queryKeys } from "@/lib/queryKeys";

/** New tournament, in three steps: the details, the schedule, and a review before publishing. */
export function NewTournamentView() {
  const pitchesQuery = useQuery({ queryKey: queryKeys.myPitches(), queryFn: () => api.getMyPitches() });
  const pitches = pitchesQuery.data;
  return (
    // What gets the focus scrolls clear of the page header and of the step's buttons, which both stay in view.
    <OwnerShell mainClassName="flex flex-col scroll-pt-28 scroll-pb-24" busy={pitchesQuery.isLoading}>
      <PageHeader title="New tournament" breadcrumb={[{ label: "Tournaments", to: "/tournaments" }, { label: "New tournament" }]} />
      <div className="w-full flex-1 p-4 pb-0 md:p-6 md:pb-0">
        {pitches && pitches.length > 0 ? (
          <NewTournament pitches={pitches} />
        ) : pitches ? (
          <Empty className="border border-border">
            <EmptyHeader>
              <EmptyTitle>Create a Pitch first</EmptyTitle>
              <EmptyDescription>A tournament is played on your own Pitches.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Link to="/pitches/new" className={buttonVariants()}>
                New Pitch
              </Link>
            </EmptyContent>
          </Empty>
        ) : pitchesQuery.isError ? (
          <AreaError message="Your Pitches could not be loaded." onAction={() => void pitchesQuery.refetch()} />
        ) : (
          <Skeleton className="h-96 max-w-2xl rounded-xl" />
        )}
      </div>
    </OwnerShell>
  );
}

const STEPS = ["The details", "The schedule", "Review"];
const WORDS = {
  unanswered: "FootConnect didn't answer, so the tournament may be published already. Try again: it's never published twice.",
  calendarChanged: "Nothing was published, because the calendar changed. Look at the matches again.",
  failed: "The tournament could not be published. Try again.",
};

function NewTournament({ pitches }: { pitches: readonly Pitch[] }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [initial] = useState(() => ({ ...newTournamentForm(new Date()), pitchIds: pitches.length === 1 ? [pitches[0]!.id] : [] }));
  const [form, setForm] = useState(initial);
  const [step, setStep] = useState(0);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const tournament = useNewTournament<TournamentDetails, Tournament>(form, {
    send: api.publishTournament,
    onSent: (published) => {
      const { id, name, closesAt } = published;
      queryClient.setQueryData(queryKeys.tournament(id), published);
      toast.success(`${name} is published. Teams can ask to enter until ${formatAlgiersDateTime(closesAt)}.`);
      void navigate({ to: "/tournaments/$id", params: { id } });
    },
    words: WORDS,
  });
  const details = checkDetails(form, new Date());
  const pitchName = (id: string) => pitches.find((pitch) => pitch.id === id)?.name ?? "A Pitch";

  function goTo(next: number) {
    tournament.resetSending();
    setStep(next);
  }
  function cancel() {
    if (JSON.stringify(form) === JSON.stringify(initial)) void navigate({ to: "/tournaments" });
    else setConfirmDiscard(true);
  }
  const update = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));

  return (
    <WizardStep titles={STEPS} step={step} firstField="tournament-name">
      {step === 0 && <TournamentDetailsStep form={form} onChange={update} onCancel={cancel} onNext={() => goTo(1)} />}
      {step === 1 && (
        <TournamentScheduleStep
          form={form}
          onChange={update}
          pitches={pitches}
          pitchName={pitchName}
          tournament={tournament}
          onCancel={cancel}
          onBack={() => goTo(0)}
          onNext={() => goTo(2)}
        />
      )}
      {step === 2 &&
        (details.ok && tournament.matches ? (
          <TournamentReviewStep
            details={details.input}
            matches={tournament.matches}
            tournament={tournament}
            pitchName={pitchName}
            onSend={() => tournament.send(details.input)}
            onCancel={cancel}
            onBack={() => goTo(1)}
          />
        ) : (
          // The day entries close has passed while the review was open.
          <AreaError message="The details need another look before you publish." actionLabel="Back to the details" onAction={() => goTo(0)} />
        ))}

      <DiscardChangesDialog
        open={confirmDiscard}
        title="Discard this tournament?"
        onKeepEditing={() => setConfirmDiscard(false)}
        onDiscard={() => {
          setConfirmDiscard(false);
          void navigate({ to: "/tournaments" });
        }}
      />
    </WizardStep>
  );
}
