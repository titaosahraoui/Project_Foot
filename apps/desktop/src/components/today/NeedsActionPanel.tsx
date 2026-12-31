import { Link } from "@tanstack/react-router";
import { useBookingPanels } from "@/components/bookings/BookingPanels";
import { EntryActions, EntryTeam } from "@/components/tournaments/EntryActions";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  actionCopy,
  drawCopy,
  dueLabel,
  summarizeNeedsAction,
  type DrawActionItem,
  type EntryActionItem,
  type NeedsActionData,
  type OwnerActionItem,
  type ProposalActionItem,
  type TournamentScoreActionItem,
} from "@/lib/needsAction";
import { matchTitle } from "@/lib/tournamentMatches";
import { proposalTerms } from "@/lib/tournamentProposals";
import { useNow } from "@/lib/useNow";
import { cn } from "@/lib/utils";

interface NeedsActionPanelProps {
  data: NeedsActionData;
  /** A part failed to load, which the page says above. */
  isPartial: boolean;
  /** Opens the Booking panel on a request or an outcome to report. */
  onOpenBooking: (bookingId: string) => void;
}

/** Requests, tournament proposals and Teams to answer, outcomes to report, scores to give and draws to make, by deadline. */
export function NeedsActionPanel({ data, isPartial, onOpenBooking }: NeedsActionPanelProps) {
  const now = useNow();
  const needs = summarizeNeedsAction(data, now);
  if (isPartial && needs.items.length === 0) return null;
  return (
    <section aria-labelledby={HEADING_ID} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <h2 id={HEADING_ID} tabIndex={-1} className="text-base font-semibold text-foreground outline-none">
        Needs your action
      </h2>
      {needs.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing needs you right now.</p>
      ) : (
        <ul className="divide-y divide-border">
          {needs.items.map((item) =>
            item.type === "TOURNAMENT_PROPOSAL" ? (
              <ProposalRow key={item.id} item={item} now={now} />
            ) : item.type === "TOURNAMENT_ENTRY" ? (
              <EntryRow key={item.id} item={item} now={now} />
            ) : item.type === "TOURNAMENT_DRAW" ? (
              <DrawRow key={item.id} item={item} now={now} />
            ) : item.type === "TOURNAMENT_SCORE" ? (
              <TournamentScoreRow key={item.id} item={item} now={now} />
            ) : (
              <ActionRow key={item.id} item={item} now={now} onOpenBooking={onOpenBooking} />
            ),
          )}
        </ul>
      )}
    </section>
  );
}

/** Where the focus goes when the row that was used has gone. */
const HEADING_ID = "needs-action-heading";

const VERB_CLASS = "h-auto min-h-8 justify-start px-2 py-1 text-left whitespace-normal";

function Due({ deadline, now }: { deadline: string; now: Date }) {
  const due = dueLabel(deadline, now);
  return <span className={cn("px-2 text-xs tabular-nums", due.urgent ? "text-destructive" : "text-muted-foreground")}>{due.text}</span>;
}

/** A Player who wants to host a tournament, answered on Requests. */
function ProposalRow({ item: { proposal, deadline }, now }: { item: ProposalActionItem; now: Date }) {
  return (
    <li className="flex flex-col gap-0.5 py-2.5">
      <Link to="/requests" className={cn(buttonVariants({ variant: "link" }), VERB_CLASS)}>
        Answer a tournament proposal
      </Link>
      <span className="px-2 text-sm text-foreground">
        {proposal.name}, {proposalTerms(proposal)}, from {proposal.host.displayName}
      </span>
      {deadline && <Due deadline={deadline} now={now} />}
    </li>
  );
}

/** A Team that asks to enter a tournament, answered here or on the tournament's page. */
function EntryRow({ item: { tournament, entry, deadline }, now }: { item: EntryActionItem; now: Date }) {
  return (
    <li className="flex flex-col gap-1.5 py-2.5">
      <Link to="/tournaments/$id" params={{ id: tournament.id }} className={cn(buttonVariants({ variant: "link" }), VERB_CLASS)}>
        Answer the Team
      </Link>
      <div className="flex flex-col gap-2 px-2">
        <EntryTeam team={entry.team} />
        <span className="text-sm text-foreground">{tournament.name}</span>
        <EntryActions tournament={tournament} entry={entry} isOpen onAnswered={() => document.getElementById(HEADING_ID)?.focus()} />
      </div>
      <Due deadline={deadline} now={now} />
    </li>
  );
}

function DrawRow({ item: { tournament, deadline }, now }: { item: DrawActionItem; now: Date }) {
  const { verb, detail } = drawCopy(tournament);
  return (
    <li className="flex flex-col gap-0.5 py-2.5">
      <Link to="/tournaments/$id" params={{ id: tournament.id }} className={cn(buttonVariants({ variant: "link" }), VERB_CLASS)}>
        {verb}
      </Link>
      <span className="px-2 text-sm text-foreground">{detail}</span>
      <Due deadline={deadline} now={now} />
    </li>
  );
}

/** A tournament match that has ended without a score. */
function TournamentScoreRow({ item: { tournament, match, deadline }, now }: { item: TournamentScoreActionItem; now: Date }) {
  const { openTournamentMatch } = useBookingPanels();
  return (
    <li className="flex flex-col gap-0.5 py-2.5">
      <Button type="button" variant="link" className={VERB_CLASS} onClick={() => openTournamentMatch(tournament, match.id, HEADING_ID)}>
        Enter the score
      </Button>
      <span className="px-2 text-sm text-foreground">
        {matchTitle(match, tournament.matches)}, {tournament.name}
      </span>
      {deadline && <Due deadline={deadline} now={now} />}
    </li>
  );
}

function ActionRow({ item, now, onOpenBooking }: { item: OwnerActionItem; now: Date; onOpenBooking: (bookingId: string) => void }) {
  const { verb, detail } = actionCopy(item);

  return (
    <li className="flex flex-col gap-0.5 py-2.5">
      {item.type === "OWNER_SCORE" && item.matchId ? (
        <Link to="/matches/$id" params={{ id: item.matchId }} className={cn(buttonVariants({ variant: "link" }), VERB_CLASS)}>
          {verb}
        </Link>
      ) : item.bookingId ? (
        // A score without a match id still opens its Booking, whose panel holds the score form.
        <Button type="button" variant="link" className={VERB_CLASS} onClick={() => onOpenBooking(item.bookingId!)}>
          {verb}
        </Button>
      ) : (
        // Owner and Admin items always carry a Booking; a Captain's challenge items don't reach the dashboard.
        <span className="px-2 text-sm font-medium text-foreground">{verb}</span>
      )}
      <span className="px-2 text-sm text-foreground">{detail}</span>
      {item.deadline && <Due deadline={item.deadline} now={now} />}
    </li>
  );
}
