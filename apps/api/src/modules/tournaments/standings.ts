import type { TournamentStage } from "@footconnect/shared";
import { shuffle } from "./draw";

/** A match of a tournament with what is known so far. `home` and `away` say where each Team comes from. */
export interface MatchState {
  number: number;
  stage: TournamentStage;
  group: string | null;
  home: string;
  away: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
  startAt: Date;
  /** Null until it has a score. */
  homeScore: number | null;
  awayScore: number | null;
  homeShootout: number | null;
  awayShootout: number | null;
  /** Awarded 3-0 without being played. Level when neither Team came, and then both lose. */
  walkover: boolean;
}

export interface Standing {
  teamId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  /** Nothing else could separate it from another Team, so FootConnect drew lots. */
  byLot: boolean;
}

const WALKOVER_GOALS = 3;
const POINTS = { won: 3, drawn: 1, lost: 0 };

/** What each Team got out of a match that has a score. */
function sidesOf({ homeTeamId, awayTeamId, homeScore, awayScore, walkover }: MatchState) {
  if (homeTeamId === null || awayTeamId === null || homeScore === null || awayScore === null) return [];
  if (walkover && homeScore === awayScore) {
    return [homeTeamId, awayTeamId].map((teamId) => ({ teamId, scored: 0, conceded: WALKOVER_GOALS }));
  }
  return [
    { teamId: homeTeamId, scored: homeScore, conceded: awayScore },
    { teamId: awayTeamId, scored: awayScore, conceded: homeScore },
  ];
}

function countUp(teamId: string, matches: MatchState[]): Omit<Standing, "byLot"> {
  const row = { teamId, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0 };
  for (const { scored, conceded } of matches.flatMap(sidesOf).filter((side) => side.teamId === teamId)) {
    const outcome = scored > conceded ? "won" : scored === conceded ? "drawn" : "lost";
    row.played += 1;
    row[outcome] += 1;
    row.goalsFor += scored;
    row.goalsAgainst += conceded;
    row.points += POINTS[outcome];
  }
  return row;
}

export const isOver = (matches: MatchState[]) => matches.every((match) => match.homeScore !== null);

/**
 * A group's table: points, goal difference, goals scored, the match between the Teams, then lots.
 * The lots come from the draw's stored seed, so they can be checked and never change. They count
 * once the group is over. Until then equal Teams keep the order of their places, because lots
 * known early would tell a Team what a draw is worth.
 */
export function groupTable(matches: MatchState[], seed: string): Standing[] {
  const places = new Map(
    matches.flatMap(({ home, away, homeTeamId, awayTeamId }) => [
      [home, homeTeamId!] as const,
      [away, awayTeamId!] as const,
    ]),
  );
  const teamIds = [...places].sort(([a], [b]) => a.localeCompare(b)).map(([, teamId]) => teamId);
  const useLots = isOver(matches);
  const inOrder = useLots ? shuffle(teamIds, `${seed}:lots`, (teamId) => teamId) : teamIds;

  const rows = inOrder.map((teamId) => {
    const row = countUp(teamId, matches);
    return { row, rank: [row.points, row.goalsFor - row.goalsAgainst, row.goalsFor] };
  });
  const isLevel = (a: number[], b: number[]) => a.every((value, i) => value === b[i]);
  const ranked = rows.map(({ row, rank }) => {
    const level = new Set(rows.filter((other) => isLevel(other.rank, rank)).map((other) => other.row.teamId));
    const between = matches.filter(({ homeTeamId, awayTeamId }) => level.has(homeTeamId!) && level.has(awayTeamId!));
    return { row, rank: [...rank, countUp(row.teamId, between).points] };
  });
  return ranked
    .map(({ row, rank }) => ({
      rank,
      row: { ...row, byLot: useLots && ranked.some((other) => other.row !== row && isLevel(other.rank, rank)) },
    }))
    .sort((a, b) => b.rank.map((value, i) => value - a.rank[i]!).find((difference) => difference !== 0) ?? 0)
    .map(({ row }) => row);
}
