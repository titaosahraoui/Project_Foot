import { useState } from "react";
import type { HostedTournament, Tournament, TournamentEntry } from "@footconnect/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDzd } from "@/lib/formatMoney";
import { formatAlgiersDateTime } from "@/lib/formatTime";
import { hasMatchesLeft } from "@/lib/tournamentMatches";
import { isHostedByPlayer, ownerActions, refundCopy, sortEntries, type TournamentPhase } from "@/lib/tournaments";
import { EntryActions, EntryTeam } from "./EntryActions";
import { RemoveTeamDialog } from "./TournamentDialogs";

interface TournamentTeamsProps {
  tournament: Tournament & Pick<HostedTournament, "accepted">;
  entries: readonly TournamentEntry[];
  phase: TournamentPhase;
  now: Date;
}

const OUT_LABELS: Partial<Record<TournamentEntry["state"], string>> = {
  DECLINED: "Declined",
  WITHDRAWN: "Withdrawn",
  REMOVED: "Removed",
};

/** The Teams of a tournament: those waiting for an answer, those in it, and those that are out. */
export function TournamentTeams({ tournament, entries, phase, now }: TournamentTeamsProps) {
  const [removing, setRemoving] = useState<TournamentEntry | null>(null);
  const { waiting, accepted, out } = sortEntries(entries);
  const isBeforeDraw = phase === "open" || phase === "draw";
  const hasPlayerHost = isHostedByPlayer(tournament);
  const actions = ownerActions(tournament);
  // Once the draw is made, a Team that is out has no match left to give up.
  const canRemove = (entry: TournamentEntry) =>
    actions.has("removeTeams") && entry.state === "ACCEPTED" && (isBeforeDraw || hasMatchesLeft(tournament.matches, entry.team.id, now));
  const row = (entry: TournamentEntry, state?: string) => (
    <li key={entry.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <EntryTeam team={entry.team} />
        {state && <Badge variant="outline">{state}</Badge>}
      </div>
      <div className="flex flex-wrap items-start gap-2">
        <EntryActions tournament={tournament} entry={entry} isOpen={phase === "open"} onAnswered={() => document.getElementById("teams-waiting")?.focus()} />
        {canRemove(entry) && (
          <Button type="button" size="sm" variant="outline" className="text-destructive" aria-label={`Remove ${entry.team.name}`} onClick={() => setRemoving(entry)}>
            Remove
          </Button>
        )}
      </div>
    </li>
  );

  /** What the owner does with the Entry Fees, or what the Player who hosts does. */
  function teamsNote(): string | null {
    const { entryFeeAmountMinor, host } = tournament;
    if (phase === "cancelled") return entryFeeAmountMinor > 0 ? refundCopy(tournament) : null;
    if (hasPlayerHost && isBeforeDraw) return `${host.displayName} hosts it. They answer the Teams${entryFeeAmountMinor > 0 ? ", mark the Entry Fees" : ""} and make the draw, in the app.`;
    if (entryFeeAmountMinor === 0) return null;
    return hasPlayerHost
      ? `${host.displayName} collects the Entry Fees and marks them.`
      : `Mark each Entry Fee of ${formatDzd(entryFeeAmountMinor)} when the Team pays you at the venue, or waive it.`;
  }

  return (
    <div className="flex max-w-5xl flex-col gap-8">
      {teamsNote() && <p className="text-sm text-muted-foreground">{teamsNote()}</p>}
      {(isBeforeDraw || waiting.length > 0) && (
        <div className="flex flex-col gap-2">
          <TeamList id="teams-waiting" title={`${!isBeforeDraw ? "Without an answer" : hasPlayerHost ? "Waiting for the Host's answer" : "Waiting for your answer"} (${waiting.length})`} empty="No Team is waiting.">
            {waiting.map((entry) => row(entry))}
          </TeamList>
          {phase === "draw" && waiting.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Entries closed on {formatAlgiersDateTime(tournament.closesAt)}, so a Team that still waits can't be accepted, and the draw declines it.
              {actions.has("edit") && " Change the closing date to accept it."}
            </p>
          )}
        </div>
      )}
      <TeamList id="teams-accepted" title={`Accepted (${accepted.length} of ${tournament.places})`} empty="No Team is in yet.">
        {accepted.map((entry) => row(entry, entry.group ? `Group ${entry.group}` : undefined))}
      </TeamList>
      {out.length > 0 && (
        <TeamList id="teams-out" title={`Declined, withdrawn or removed (${out.length})`} empty="">
          {out.map((entry) => row(entry, OUT_LABELS[entry.state]))}
        </TeamList>
      )}
      {removing && <RemoveTeamDialog tournament={tournament} entry={removing} onClose={() => setRemoving(null)} />}
    </div>
  );
}

function TeamList({ id, title, empty, children }: { id: string; title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3 id={id} tabIndex={-1} className="text-base font-semibold text-foreground outline-none">
        {title}
      </h3>
      {children.length > 0 ? <ul className="divide-y divide-border rounded-lg border border-border bg-card">{children}</ul> : <p className="text-sm text-muted-foreground">{empty}</p>}
    </section>
  );
}
