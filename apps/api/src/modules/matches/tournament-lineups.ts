import type { MatchStatus } from "@footconnect/shared";
import type { RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import * as tournamentsService from "../tournaments/tournaments.service";
import * as repo from "./matches.repository";

/**
 * A Player plays for one Team per tournament: the one whose Lineup had them first (Spec 26). A
 * match that wasn't played, because it was cancelled or a Team didn't come, doesn't count.
 */

/** The Lineups of the other matches of its tournament that have started. */
export interface TournamentLineups {
  /** Of the matches that decide who can play in this one, the first to decide first. */
  earlier: Pick<repo.StartedLineup, "teamId" | "players">[];
  /** Of matches that came after this one, when its Lineups are kept late. */
  later: repo.StartedLineup[];
}

/**
 * Locks who plays for whom in the tournament until the transaction ends. The caller holds the
 * match's lock, and locks no other match after this. Null for a match outside tournaments.
 */
export async function lockTournamentLineups(
  match: { id: string; startAt: Date },
  now: Date,
  tx: RepositoryContext,
): Promise<TournamentLineups | null> {
  const tournamentMatchId = await repo.findTournamentMatchId(match.id, tx);
  if (!tournamentMatchId) return null;
  const { tournamentId, numbers } = await tournamentsService.getMatchNumbers(tournamentMatchId, tx);
  await repo.lockTournamentLineups(tournamentId, tx);

  const compareMatches = (a: MatchOrder, b: MatchOrder) =>
    Number(b.status === "VERIFIED") - Number(a.status === "VERIFIED") || // Elo has counted it
    a.startAt.getTime() - b.startAt.getTime() ||
    numbers.get(a.tournamentMatchId)! - numbers.get(b.tournamentMatchId)!;
  const orderOf = ({ match: { booking, ...other } }: repo.StartedLineup): MatchOrder => ({
    ...other,
    tournamentMatchId: booking.tournamentMatchId!,
  });
  const others = (await repo.findStartedLineups([...numbers.keys()], now, tx))
    .filter((lineup) => lineup.matchId !== match.id)
    // In one match, the Lineup set first, as at its kick-off.
    .sort((a, b) => compareMatches(orderOf(a), orderOf(b)) || a.submittedAt.getTime() - b.submittedAt.getTime());
  const own: MatchOrder = { startAt: match.startAt, status: "SCHEDULED", tournamentMatchId };
  const comesFirst = (lineup: repo.StartedLineup) => compareMatches(orderOf(lineup), own) < 0;
  return { earlier: others.filter(comesFirst), later: others.filter((lineup) => !comesFirst(lineup)) };
}

interface MatchOrder {
  startAt: Date;
  status: MatchStatus;
  tournamentMatchId: string;
}

/**
 * Who has already played for another Team, so can't play for this one. The first Lineup with a
 * Player decides: one after it can still have them, until its own kick-off is dealt with.
 */
export function playersOfOtherTeams(tournament: TournamentLineups | null, teamId: string): Set<string> {
  const teamOf = new Map<string, string>();
  for (const lineup of tournament?.earlier ?? []) {
    for (const { userId } of lineup.players) if (!teamOf.has(userId)) teamOf.set(userId, lineup.teamId);
  }
  return new Set([...teamOf.keys()].filter((userId) => teamOf.get(userId) !== teamId));
}

export async function assertPlayForThisTeam(
  match: { id: string; startAt: Date },
  { teamId, players }: { teamId: string; players: { userId: string; displayName: string }[] },
  now: Date,
  tx: RepositoryContext,
): Promise<void> {
  const taken = playersOfOtherTeams(await lockTournamentLineups(match, now, tx), teamId);
  const player = players.find(({ userId }) => taken.has(userId));
  if (player) {
    throw new HttpError(
      422,
      `${player.displayName} has already played for another Team in this tournament`,
      "CONDITIONS_VIOLATION",
    );
  }
}

/**
 * These Players play for this Team from now on: not for its opponent in this match, whose Lineup
 * comes next, nor in the Lineups that other Teams kept for later matches.
 */
export async function settlePlayers(
  tournament: TournamentLineups | null,
  { teamId, userIds }: { teamId: string; userIds: string[] },
  tx: RepositoryContext,
): Promise<void> {
  if (!tournament) return;
  tournament.earlier.push({ teamId, players: userIds.map((userId) => ({ userId })) });
  const others = tournament.later.filter((lineup) => lineup.teamId !== teamId).map((lineup) => lineup.id);
  await repo.removeLineupPlayers(others, userIds, tx);
}
