import { groupTable, isOver, type MatchState } from "./standings";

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
 * that has started keeps its Teams (ADR 0012). If one of them came from a group and shouldn't be
 * there any more, that group's other place stays as it is too: otherwise a Team could be in two
 * matches, or lose the place it has a right to.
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
  /** The two places of a group change together or not at all. A match has one winner. */
  const originOf = (source: string) => (source.startsWith("W") ? source : source[0]!);
  const settled = new Set(
    knockout
      .filter(hasStarted)
      .flatMap(({ home, away, homeTeamId, awayTeamId }) => [
        { source: home, teamId: homeTeamId },
        { source: away, teamId: awayTeamId },
      ])
      .filter(({ source, teamId }) => decided.get(source) !== teamId)
      .map(({ source }) => originOf(source)),
  );
  const teamFor = (source: string, current: string | null) =>
    settled.has(originOf(source)) ? current : (decided.get(source) ?? null);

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
