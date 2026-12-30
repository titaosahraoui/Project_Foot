import type { Shootout } from "@footconnect/shared";
import { groupTable, isOver, type MatchState } from "./standings";

export const shootoutOf = ({
  homeShootout,
  awayShootout,
}: Pick<MatchState, "homeShootout" | "awayShootout">): Shootout | null =>
  homeShootout === null || awayShootout === null ? null : { homeScore: homeShootout, awayScore: awayShootout };

/** The Team that goes on, or null when that isn't decided. */
export function winnerOf({ homeTeamId, awayTeamId, ...match }: MatchState): string | null {
  if (match.homeScore === null || match.awayScore === null) return null;
  const difference = match.homeScore - match.awayScore || (match.homeShootout ?? 0) - (match.awayShootout ?? 0);
  if (difference === 0) return null;
  return difference > 0 ? homeTeamId : awayTeamId;
}

/** Which Team is behind each source decided so far: "A1" once group A is over, "W13" once match 13 has a score. */
function decidedSources(matches: MatchState[], seed: string): Map<string, string> {
  const sources = new Map<string, string>();
  const groups = new Set(matches.flatMap((match) => match.group ?? []));
  for (const group of groups) {
    const own = matches.filter((match) => match.group === group);
    if (!isOver(own)) continue;
    const [first, second] = groupTable(own, seed);
    sources.set(`${group}1`, first!.teamId).set(`${group}2`, second!.teamId);
  }
  for (const match of matches) {
    const winner = match.stage === "GROUP" ? null : winnerOf(match);
    if (winner) sources.set(`W${match.number}`, winner);
  }
  return sources;
}

export interface NewPairing<Match extends MatchState = MatchState> {
  match: Match;
  /** Null while the round before hasn't decided it. */
  homeTeamId: string | null;
  awayTeamId: string | null;
}

/**
 * The knockout matches whose Teams should change, now that the scores are what they are. A match
 * that has started keeps its Teams (ADR 0012). The group's other place then goes to one of its first
 * two Teams that isn't in a started match: the Team it has already, or else the better one.
 */
export function findNewPairings<Match extends MatchState>(
  matches: Match[],
  seed: string,
  now: Date,
): NewPairing<Match>[] {
  const decided = decidedSources(matches, seed);
  const knockout = matches.filter((match) => match.stage !== "GROUP");
  const hasStarted = (match: Match) =>
    match.homeTeamId !== null && match.awayTeamId !== null && match.startAt <= now;
  const started = knockout.filter(hasStarted);
  const takenSources = new Set(started.flatMap((match) => [match.home, match.away]));
  const playing = new Set(started.flatMap((match) => [match.homeTeamId, match.awayTeamId]));

  const teamFor = (source: string, current: string | null): string | null => {
    const [first, second] = [`${source[0]}1`, `${source[0]}2`];
    const other = source === first ? second : first;
    if (source.startsWith("W") || !takenSources.has(other)) return decided.get(source) ?? null;
    const free = [first, second].flatMap((place) => decided.get(place) ?? []).filter((teamId) => !playing.has(teamId));
    return free.find((teamId) => teamId === current) ?? free[0] ?? null;
  };

  return knockout
    .filter((match) => !hasStarted(match))
    .map((match) => ({
      match,
      homeTeamId: teamFor(match.home, match.homeTeamId),
      awayTeamId: teamFor(match.away, match.awayTeamId),
    }))
    .filter(
      ({ match, homeTeamId, awayTeamId }) => homeTeamId !== match.homeTeamId || awayTeamId !== match.awayTeamId,
    );
}
