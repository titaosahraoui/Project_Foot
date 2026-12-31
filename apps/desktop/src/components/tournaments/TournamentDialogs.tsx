import { useRef, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BOOKING_MESSAGE_MAX_LENGTH, type Tournament, type TournamentEntry } from "@footconnect/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { algiersInstant, formatAlgiersDateTime, utcIsoToAlgiersLocal } from "@/lib/formatTime";
import { useCommandKeys } from "@/lib/idempotency";
import { closingProblem } from "@/lib/newTournament";
import { refreshTournaments } from "@/lib/tournamentQueries";
import { countEntries, countOf, latestClosing, matchesDropped, paidTeams, tournamentDates } from "@/lib/tournaments";
import { ClosingFields } from "./ClosingFields";

interface CommandDialogProps {
  title: string;
  description?: ReactNode;
  /** What pressing the button changes, one line for each thing. */
  changes?: readonly (string | false)[];
  children?: ReactNode;
  submit: string;
  submitting: string;
  keep: string;
  isDestructive?: boolean;
  /** Null when what was typed can't be sent. Only called on submit. */
  prepare?: () => boolean;
  /** Resolves to the tournament when the API answers with it. */
  run: () => Promise<Tournament | void>;
  success: string;
  onClose: () => void;
}

/** One command on a tournament, with what it changes. It stays open until the API has answered. */
function CommandDialog({ title, description, changes = [], children, submit, submitting, keep, isDestructive, prepare, run, success, onClose }: CommandDialogProps) {
  const queryClient = useQueryClient();
  const command = useMutation({
    mutationFn: run,
    onSuccess: async (tournament) => {
      toast.success(success);
      onClose();
      await refreshTournaments(queryClient, tournament ?? undefined);
    },
  });
  const lines = changes.filter((line): line is string => Boolean(line));

  return (
    <Dialog open onOpenChange={(open) => !open && !command.isPending && onClose()}>
      <DialogContent finalFocus={() => document.getElementById("tournament-summary")}>
        <DialogHeader>
          <DialogTitle className="font-sans">{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form
          noValidate
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            if (!command.isPending && (!prepare || prepare())) command.mutate();
          }}
        >
          {children}
          {lines.length > 0 && (
            <ul aria-label="What changes" className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          {command.isError && (
            <Alert variant="destructive">
              <AlertDescription>{command.error.message || "This could not be saved. Try again."}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" aria-disabled={command.isPending} onClick={() => !command.isPending && onClose()}>
              {keep}
            </Button>
            <Button type="submit" variant={isDestructive ? "destructive" : "default"} aria-disabled={command.isPending}>
              {command.isPending ? submitting : submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface TournamentDialogProps {
  tournament: Tournament;
  entries: readonly TournamentEntry[];
  onClose: () => void;
}

/** Puts the Teams in groups, once and for all. */
export function DrawDialog({ tournament, entries, onClose }: TournamentDialogProps) {
  const { keyFor } = useCommandKeys();
  const { accepted, waiting } = countEntries(entries);
  const empty = tournament.places - accepted;
  return (
    <CommandDialog
      title={`Make the draw for ${tournament.name}?`}
      description="FootConnect puts the strongest Teams in different groups, and the rest at random. Nobody can change or repeat it."
      changes={[
        `${countOf(accepted, "Team")} ${accepted === 1 ? "is" : "are"} in, and no other Team can enter.`,
        waiting > 0 && `${countOf(waiting, "Team")} still waiting ${waiting === 1 ? "is" : "are"} declined.`,
        empty > 0 && `${countOf(empty, "place")} ${empty === 1 ? "is" : "are"} empty, so ${matchesDropped({ places: tournament.places, accepted })} matches are dropped and their times are free again.`,
      ]}
      keep="Not yet"
      submit="Make the draw"
      submitting="Making the draw"
      success="The draw is made. Each Team has its group."
      run={() => api.drawTournament(tournament.id, keyFor("draw"))}
      onClose={onClose}
    />
  );
}

/** Another day or time for entries to close, also after they have closed. */
export function ClosingDateDialog({ tournament, entries, onClose }: TournamentDialogProps) {
  const [{ day, time }, setClosing] = useState(() => {
    const { dateStr, timeStr } = utcIsoToAlgiersLocal(tournament.closesAt);
    return { day: dateStr, time: timeStr };
  });
  const [tried, setTried] = useState(false);
  const latest = latestClosing(tournamentDates(tournament.matches).startAt);
  const closesAt = day ? algiersInstant(day, time).toISOString() : null;
  const isPastLatest = closesAt !== null && closesAt > latest;
  const problem = closingProblem(closesAt, new Date()) ?? (isPastLatest ? `Choose ${formatAlgiersDateTime(latest)} or earlier.` : null);
  const hasClosed = new Date(tournament.closesAt) <= new Date();
  const { waiting } = countEntries(entries);
  const canMove = new Date(latest) > new Date();

  return (
    <CommandDialog
      title="Change when entries close"
      description={
        canMove
          ? `Now ${formatAlgiersDateTime(tournament.closesAt)}. The latest is ${formatAlgiersDateTime(latest)}, 48 hours before the first match.`
          : `The first match is less than 48 hours away, so entries can't ${hasClosed ? "open again" : "close later"}.`
      }
      changes={[
        hasClosed && "Entries open again until then, so Teams can ask to enter.",
        hasClosed && waiting > 0 && `You can accept the ${countOf(waiting, "Team")} still waiting.`,
        "You make the draw once entries have closed. The matches keep their times.",
      ]}
      keep="Keep the date"
      submit="Change the date"
      submitting="Saving"
      success="The closing date is changed."
      prepare={() => {
        setTried(true);
        if (problem) document.getElementById("change-closes-day")?.focus();
        return !problem;
      }}
      run={() => api.updateTournament(tournament.id, { closesAt: closesAt! })}
      onClose={onClose}
    >
      <ClosingFields idPrefix="change" day={day} time={time} onChange={setClosing} problem={tried ? (problem ?? undefined) : undefined} help="In Algiers." />
    </CommandDialog>
  );
}

/** A reason typed in a dialog. `check` sends the focus to it when it's missing. */
function useReason() {
  const [typed, setTyped] = useState("");
  const [tried, setTried] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const text = typed.trim();
  return {
    text,
    check: () => {
      setTried(true);
      if (!text) ref.current?.focus();
      return text !== "";
    },
    field: { ref, value: typed, problem: tried && !text ? "Give a reason." : null, onChange: setTyped },
  };
}

function ReasonField({ label, problem, onChange, ...field }: { label: string } & ReturnType<typeof useReason>["field"]) {
  return (
    <Field data-invalid={!!problem}>
      <FieldLabel htmlFor="command-reason">{label}</FieldLabel>
      <Textarea
        id="command-reason"
        rows={3}
        maxLength={BOOKING_MESSAGE_MAX_LENGTH}
        aria-invalid={!!problem}
        aria-describedby={problem ? "command-reason-error" : undefined}
        onChange={(e) => onChange(e.target.value)}
        {...field}
      />
      {problem && <FieldError id="command-reason-error">{problem}</FieldError>}
    </Field>
  );
}

/** Ends a tournament for good. It names the Teams that have paid, because the Host refunds them. */
export function CancelTournamentDialog({ tournament, entries, onClose }: TournamentDialogProps) {
  const { keyFor } = useCommandKeys();
  const reason = useReason();
  const now = new Date().toISOString();
  const toCome = tournament.matches.filter((match) => match.startAt > now).length;
  const paid = paidTeams(entries);

  return (
    <CommandDialog
      title={`Cancel ${tournament.name}?`}
      description="This can't be undone."
      changes={[
        toCome > 0 && `${countOf(toCome, "match", "matches")} to come ${toCome === 1 ? "is" : "are"} cancelled, and the times are free again.`,
        toCome < tournament.matches.length && "Matches already played keep their score and their Elo, and nobody wins.",
        "No Team's reliability changes.",
        paid.length > 0 && `${countOf(paid.length, "Team")} paid the Entry Fee: ${paid.map((entry) => entry.team.name).join(", ")}. Refunds happen outside FootConnect.`,
      ]}
      keep="Keep the tournament"
      submit="Cancel tournament"
      submitting="Cancelling"
      isDestructive
      success={`${tournament.name} is cancelled.`}
      prepare={reason.check}
      run={() => api.cancelTournament(tournament.id, { reason: reason.text }, keyFor(`cancel:${reason.text}`))}
      onClose={onClose}
    >
      <ReasonField label="Reason for the Teams" {...reason.field} />
    </CommandDialog>
  );
}

/** Takes a Team out of the tournament. Its fee, if paid, is the Host's to refund. */
export function RemoveTeamDialog({ tournament, entry, onClose }: { tournament: Tournament; entry: TournamentEntry; onClose: () => void }) {
  const { keyFor } = useCommandKeys();
  const reason = useReason();
  const { name } = entry.team;
  return (
    <CommandDialog
      title={`Remove ${name}?`}
      description={`This can't be undone: a removed Team can't ask to enter ${tournament.name} again.`}
      changes={[
        tournament.status === "OPEN" ? "Its place is free for another Team." : "Its matches that have kicked off stand. The other Team wins the rest 3–0, a Walkover, and their times are free again.",
        "Its reliability doesn't change.",
        entry.paymentStatus === "PAID_AT_VENUE" && "Its Entry Fee is marked as paid. Refunds happen outside FootConnect.",
      ]}
      keep="Keep the Team"
      submit="Remove the Team"
      submitting="Removing"
      isDestructive
      success={`${name} is removed.`}
      prepare={reason.check}
      run={async () => {
        await api.removeTournamentEntry(tournament.id, entry.id, { reason: reason.text }, keyFor(`remove:${reason.text}`));
      }}
      onClose={onClose}
    >
      <ReasonField label="Reason for the Team" {...reason.field} />
    </CommandDialog>
  );
}
