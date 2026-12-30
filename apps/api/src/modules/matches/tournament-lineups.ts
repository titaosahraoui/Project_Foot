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
  /** Of the matches that decide who can play in this one. */
  earlier: repo.StartedLineup[];
  /** Of matches that came after this one, when its Lineups are kept late. */
  later: repo.StartedLineup[];
}

const NO_LINEUPS: TournamentLineups = { earlier: [], later: [] };

/**
 * Locks who plays for whom in the tournament until the transaction ends. The caller holds the
 * match's lock, and locks no other match after this. Without a tournament there is nothing to lock.
 */
export async function lockTournamentLineups(
  match: { id: string; startAt: Date },
  now: Date,
  tx: RepositoryContext,
): Promise<TournamentLineups> {
  const tournamentMatchId = await repo.findTournamentMatchId(match.id, tx);
  if (!tournamentMatchId) return NO_LINEUPS;
  const { tournamentId, numbers } = await tournamentsService.getMatchNumbers(tournamentMatchId, tx);
  await repo.lockTournamentLineups(tournamentId, tx);

  const others = (await repo.findStartedLineups([...numbers.keys()], now, tx)).filter((l) => l.matchId !== match.id);
  const comesFirst = ({ match: other }: repo.StartedLineup) => {
    if (other.status === "VERIFIED") return true; // Elo has counted it
    const difference =
      other.startAt.getTime() - match.startAt.getTime() ||
      numbers.get(other.booking.tournamentMatchId!)! - numbers.get(tournamentMatchId)!;
    return difference < 0;
  };
  return { earlier: others.filter(comesFirst), later: others.filter((lineup) => !comesFirst(lineup)) };
}

/** Who has already played for another Team, so can't play for this one. */
export const playersOfOtherTeams = ({ earlier }: TournamentLineups, teamId: string) =>
  new Set(earlier.filter((l) => l.teamId !== teamId).flatMap((l) => l.players.map((player) => player.userId)));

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

/** Takes these Players out of the Lineups that other Teams kept for later matches. */
export async function removeFromLaterLineups(
  { later }: TournamentLineups,
  { teamId, userIds }: { teamId: string; userIds: string[] },
  tx: RepositoryContext,
): Promise<void> {
  const others = later.filter((lineup) => lineup.teamId !== teamId).map((lineup) => lineup.id);
  await repo.removeLineupPlayers(others, userIds, tx);
}
