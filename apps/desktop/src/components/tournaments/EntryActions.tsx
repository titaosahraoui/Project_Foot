import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { HostedTournament, TournamentEntry } from "@footconnect/shared";
import { PaymentStatusBadge } from "@/components/bookings/PaymentStatusBadge";
import { PaymentToggle } from "@/components/bookings/PaymentToggle";
import { TeamReliabilityBadge } from "@/components/teams/TeamReliabilityBadge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { PAYMENT_LABELS } from "@/lib/bookingPresentation";
import { useCommandKeys } from "@/lib/idempotency";
import { isRefusal } from "@/lib/newTournament";
import { queryKeys } from "@/lib/queryKeys";
import { ownerActions, teamDivision } from "@/lib/tournaments";

/** What helps the Host decide: the Team's Division, its Strength for the Format and its reliability. */
export function EntryTeam({ team }: { team: TournamentEntry["team"] }) {
  return (
    <div className="min-w-0">
      <p className="break-words text-sm font-medium text-foreground">{team.name}</p>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground tabular-nums">
        {teamDivision(team)}, Strength {team.strength}
        <TeamReliabilityBadge summary={team.reliability} />
      </p>
    </div>
  );
}

interface EntryActionsProps {
  tournament: Pick<HostedTournament, "id" | "hostId" | "pitchOwnerId" | "name" | "places" | "accepted" | "status" | "entryFeeAmountMinor">;
  entry: TournamentEntry;
  /** Entries are still open. Once they close, a Team can only be declined. */
  isOpen: boolean;
  /** The Team has its answer, so its row is about to leave the list with the button that was pressed. */
  onAnswered: () => void;
}

/**
 * Accept or decline a Team that waits, and mark its Entry Fee: the same on the tournament's page and in Needs your
 * action. When a Player hosts, both are theirs, so the owner only sees where the fee stands.
 */
export function EntryActions({ tournament, entry, isOpen, onAnswered }: EntryActionsProps) {
  const queryClient = useQueryClient();
  const { keyFor, settle } = useCommandKeys();
  const [confirmDecline, setConfirmDecline] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.tournamentsAll() });
  const { id: tournamentId, entryFeeAmountMinor } = tournament;
  const actions = ownerActions(tournament);
  // Nobody answers a Team once the tournament is cancelled, but a fee it paid can still be undone.
  const isWaiting = entry.state === "ASKED" && actions.has("answerTeams");
  const isFull = tournament.accepted >= tournament.places;

  const answer = useMutation({
    mutationFn: (command: "accept" | "decline") => {
      const send = command === "accept" ? api.acceptTournamentEntry : api.declineTournamentEntry;
      return send(tournamentId, entry.id, keyFor(command));
    },
    onSuccess: async (_, command) => {
      toast.success(command === "accept" ? `${entry.team.name} is in ${tournament.name}.` : `${entry.team.name} is declined.`);
      onAnswered();
      await refresh();
    },
    onError: async (err, command) => {
      // The Team may have withdrawn, or the last place gone. A lost answer keeps its key, so a retry replays it.
      if (isRefusal(err)) settle(command);
      await refresh();
    },
  });
  const payment = useMutation({
    mutationFn: (paymentStatus: TournamentEntry["paymentStatus"]) => api.updateEntryFeePayment(tournamentId, entry.id, { paymentStatus }),
    onSuccess: async (_, paymentStatus) => {
      toast.success(`${entry.team.name}: ${PAYMENT_LABELS[paymentStatus].toLowerCase()}.`);
      await Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: queryKeys.insightsAll() })]);
    },
  });
  const isBusy = answer.isPending || payment.isPending;
  const error = answer.error ?? payment.error;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {entryFeeAmountMinor > 0 && !actions.has("markEntryFees") && <PaymentStatusBadge status={entry.paymentStatus} />}
        {entryFeeAmountMinor > 0 && actions.has("markEntryFees") && (
          <PaymentToggle
            aria-label={`Entry Fee of ${entry.team.name}`}
            // Shows the choice while it saves.
            value={payment.isPending ? payment.variables : entry.paymentStatus}
            onChange={(next) => {
              if (isBusy) return;
              answer.reset();
              payment.mutate(next);
            }}
          />
        )}
        {isWaiting && (
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" aria-disabled={isBusy} aria-label={`Decline ${entry.team.name}`} onClick={() => !isBusy && setConfirmDecline(true)}>
              Decline
            </Button>
            {isOpen && !isFull && (
              <Button
                type="button"
                size="sm"
                aria-disabled={isBusy}
                aria-label={`Accept ${entry.team.name}`}
                onClick={() => {
                  if (isBusy) return;
                  payment.reset();
                  answer.mutate("accept");
                }}
              >
                {answer.isPending && answer.variables === "accept" ? "Accepting" : "Accept"}
              </Button>
            )}
          </div>
        )}
      </div>
      {isWaiting && isOpen && isFull && <p className="text-xs text-muted-foreground">Every place is taken.</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message || "This could not be saved. Try again."}
        </p>
      )}

      <AlertDialog open={confirmDecline} onOpenChange={setConfirmDecline}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-sans">Decline {entry.team.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This can't be undone: a declined Team can't ask to enter {tournament.name} again.
              {entry.paymentStatus === "PAID_AT_VENUE" && " Its Entry Fee is marked as paid. Refunds happen outside FootConnect."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep waiting</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setConfirmDecline(false);
                payment.reset();
                answer.mutate("decline");
              }}
            >
              Decline
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
