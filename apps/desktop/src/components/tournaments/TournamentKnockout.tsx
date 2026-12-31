import { Check } from "lucide-react";
import type { Tournament, TournamentMatch } from "@footconnect/shared";
import { formatAlgiersDateTime } from "@/lib/formatTime";
import { canEnterScore, knockoutRounds, matchName, sourceLabel, winningSide } from "@/lib/tournamentMatches";
import { cn } from "@/lib/utils";

interface TournamentKnockoutProps {
  matches: Tournament["matches"];
  pitchName: (pitchId: string) => string;
  now: Date;
  /** The id of the button that opens a match, for the focus to come back to. */
  buttonId: (match: TournamentMatch) => string;
  onOpen: (match: TournamentMatch) => void;
}

/** The matches after the groups, a column for each round. Each opens its panel. */
export function TournamentKnockout({ matches, pitchName, now, buttonId, onOpen }: TournamentKnockoutProps) {
  return (
    <div className="grid grid-flow-col auto-cols-[minmax(15rem,20rem)] gap-6 overflow-x-auto pb-2">
      {knockoutRounds(matches).map((round) => (
        <section key={round.name} aria-label={round.name} className="flex flex-col gap-3">
          <h3 className="text-base font-semibold text-foreground">{round.name}</h3>
          <ol className="flex flex-1 flex-col justify-around gap-3">
            {round.matches.map((match) => (
              <li key={match.id}>
                <KnockoutMatch id={buttonId(match)} match={match} matches={matches} pitchName={pitchName(match.pitchId)} now={now} onOpen={() => onOpen(match)} />
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

interface KnockoutMatchProps {
  id: string;
  match: TournamentMatch;
  /** All of the tournament's. */
  matches: Tournament["matches"];
  pitchName: string;
  now: Date;
  onOpen: () => void;
}

function KnockoutMatch({ id, match, matches, pitchName, now, onOpen }: KnockoutMatchProps) {
  const { score, homeTeam, awayTeam } = match;
  const winner = winningSide(score);
  const isPenalties = Boolean(score?.shootout);
  const sides = [
    { side: "home", team: homeTeam, from: match.home, goals: score?.homeScore, penalties: score?.shootout?.homeScore },
    { side: "away", team: awayTeam, from: match.away, goals: score?.awayScore, penalties: score?.shootout?.awayScore },
  ];
  return (
    <button
      id={id}
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col gap-2 rounded-lg border border-border bg-card p-3 text-left text-sm transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none"
    >
      <span className="flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground tabular-nums">
        <span>{matchName(match, matches)}</span>
        <span>{match.hasTime ? `${formatAlgiersDateTime(match.startAt)}, ${pitchName}` : score ? "Not played" : "No time on the Pitch"}</span>
      </span>
      {sides.map(({ side, team, from, goals, penalties }) => (
        <span key={side} className={cn("flex items-center gap-2", winner === side ? "font-semibold text-foreground" : team ? "text-foreground" : "text-muted-foreground")}>
          <span className="min-w-0 break-words">{team?.name ?? sourceLabel(from, matches)}</span>
          {winner === side && (
            <>
              <Check aria-hidden className="size-4 shrink-0 text-success" />
              <span className="sr-only">won</span>
            </>
          )}
          {score && (
            <span className="ml-auto shrink-0 tabular-nums">
              {goals}
              {isPenalties && ` (${penalties})`}
            </span>
          )}
        </span>
      ))}
      {isPenalties && <span className="text-xs text-muted-foreground">Penalties in brackets</span>}
      {score?.walkover && <span className="text-xs text-muted-foreground">{winner ? "Walkover" : "Walkover, both Teams lose"}</span>}
      {canEnterScore(match, now) && <span className="text-xs font-medium text-warning">Enter the score</span>}
    </button>
  );
}
