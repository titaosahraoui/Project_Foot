import type { Shootout } from "@footconnect/shared";
import { groupTable, isOver, WALKOVER_GOALS, type MatchState } from "./standings";

export const shootoutOf = ({
  homeShootout,
  awayShootout,
}: Pick<MatchState, "homeShootout" | "awayShootout">): Shootout | null =>
  homeShootout === null || awayShootout === null ? null : { homeScore: homeShootout, awayScore: awayShootout };

/** The Team that goes on, or null when that isn't decided, or neither Team came. */
export function winnerOf({ homeTeamId, awayTeamId, ...match }: MatchState): string | null {
  if (match.homeScore === null || match.awayScore === null) return null;
  const difference = match.homeScore - match.awayScore || (match.homeShootout ?? 0) - (match.awayShootout ?? 0);
  if (difference === 0) return null;
  return difference > 0 ? homeTeamId : awayTeamId;
}

/** The score of a match awarded without being played: 3-0, or 0-0 when neither Team came. */
export const walkoverScore = (homeCame: boolean, awayCame: boolean) => ({
  homeScore: homeCame && !awayCame ? WALKOVER_GOALS : 0,
  awayScore: awayCame && !homeCame ? WALKOVER_GOALS : 0,
});

/**
 * Which Team is behind each source decided so far: "A1" once group A is over, "W13" once match 13
 * has a score. Null is nobody, because neither Team came to that match.
 */
function decidedSources(matches: MatchState[], seed: string): Map<string, string | null> {
  const sources = new Map<string, string | null>();
  const groups = new Set(matches.flatMap((match) => match.group ?? []));
  for (const group of groups) {
    const own = matches.filter((match) => match.group === group);
    if (!isOver(own)) continue;
    const [first, second] = groupTable(own, seed);
    sources.set(`${group}1`, first!.teamId).set(`${group}2`, second!.teamId);
  }
  for (const match of matches) {
    if (match.stage !== "GROUP" && match.homeScore !== null) sources.set(`W${match.number}`, winnerOf(match));
  }
  return sources;
}

/** A match, and what has its time now: the match itself, its Booking, or neither. */
export interface ScheduledState extends MatchState {
  holdsTime: boolean;
  isBooked: boolean;
}

/** What a match becomes. */
export interface MatchChange<Match extends ScheduledState = ScheduledState> {
  match: Match;
  /** Null while the round before hasn't decided it, and when nobody comes from there. */
  homeTeamId: string | null;
  awayTeamId: string | null;
  /** False once one of its Teams can't come, even before the other is known. */
  isPlayed: boolean;
  /** Its score when it won't be played and both sides are decided. */
  walkover: ReturnType<typeof walkoverScore> | null;
}

/**
 * The matches that should change, now that the scores and the Teams still in the tournament are
 * what they are: the Teams of the knockout, and a Walkover where a Team has gone. A match that has
 * started keeps its Teams (ADR 0012), and so does a Walkover once its time has passed. The group's
 * other place then goes to one of its first two Teams that isn't in a started match: the Team it
 * has already, or else the better one.
 */
export function findChanges<Match extends ScheduledState>(
  matches: Match[],
  { seed, goneTeamIds, now }: { seed: string; goneTeamIds: Set<string>; now: Date },
): MatchChange<Match>[] {
  const hasStarted = (match: Match) => match.startAt <= now && (match.isBooked || match.homeScore !== null);
  const started = matches.filter((match) => match.stage !== "GROUP" && hasStarted(match));
  const takenSources = new Set(started.flatMap((match) => [match.home, match.away]));
  const playing = new Set(started.flatMap((match) => [match.homeTeamId, match.awayTeamId]));

  /** Undefined while it isn't decided. */
  const teamFor = (decided: Map<string, string | null>, source: string, current: string | null) => {
    const [first, second] = [`${source[0]}1`, `${source[0]}2`];
    const other = source === first ? second : first;
    if (source.startsWith("W") || !takenSources.has(other)) return decided.get(source);
    const free = [first, second].flatMap((place) => decided.get(place) ?? []).filter((teamId) => !playing.has(teamId));
    return free.find((teamId) => teamId === current) ?? free[0];
  };
  const comes = (teamId: string | null) => teamId !== null && !goneTeamIds.has(teamId);

  const changes: MatchChange<Match>[] = [];
  // In the order of the rounds, because a Walkover can decide the next match, which can be one too.
  const states = [...matches].sort((a, b) => a.number - b.number);
  for (const [i, match] of states.entries()) {
    // A Walkover in a group stays, also when its winner leaves later.
    if (hasStarted(match) || (match.stage === "GROUP" && match.homeScore !== null)) continue;
    const decided = match.stage === "GROUP" ? null : decidedSources(states, seed);
    const home = decided ? teamFor(decided, match.home, match.homeTeamId) : match.homeTeamId;
    const away = decided ? teamFor(decided, match.away, match.awayTeamId) : match.awayTeamId;

    const isPlayed = [home, away].every((teamId) => teamId === undefined || comes(teamId));
    const walkover =
      isPlayed || home === undefined || away === undefined ? null : walkoverScore(comes(home), comes(away));
    const next = {
      ...match,
      homeTeamId: home ?? null,
      awayTeamId: away ?? null,
      homeScore: walkover?.homeScore ?? null,
      awayScore: walkover?.awayScore ?? null,
      walkover: walkover !== null,
    };
    const isSame =
      (["homeTeamId", "awayTeamId", "homeScore", "awayScore", "walkover"] as const).every((k) => next[k] === match[k]) &&
      (isPlayed || !(match.holdsTime || match.isBooked));
    if (isSame) continue;
    states[i] = next;
    changes.push({ match, homeTeamId: next.homeTeamId, awayTeamId: next.awayTeamId, isPlayed, walkover });
  }
  return changes;
}

/** Whether a Team can still have a match to play in a drawn tournament. */
export function isStillIn(matches: ScheduledState[], teamId: string, now: Date): boolean {
  const own = matches
    .filter((match) => match.homeTeamId === teamId || match.awayTeamId === teamId)
    .sort((a, b) => a.number - b.number);
  const last = own.at(-1);
  if (!last) return false;
  // The final under way is the last thing it does here.
  if (last.stage === "FINAL") return last.homeScore === null && !(last.isBooked && last.startAt <= now);
  if (own.some((match) => match.homeScore === null)) return true;
  if (last.stage !== "GROUP") return winnerOf(last) === teamId;
  return !isOver(matches.filter((match) => match.group === last.group));
}
