import type { FormatCode, MatchStatus } from "@footconnect/shared";
import { withTransaction, type RepositoryContext } from "../../lib/transaction";
import * as teamsService from "../teams/teams.service";
import * as repo from "./matches.repository";
import * as repliesService from "./replies/replies.service";
import { lockTournamentLineups, playersOfOtherTeams, settlePlayers } from "./tournament-lineups";

/** Not played, or already verified with the Lineups it had. */
const SETTLED: readonly MatchStatus[] = ["CANCELLED", "NO_SHOW", "VERIFIED"];

/**
 * From kick-off, keeps the saved Lineup of each Team whose Captain submitted none (Spec 17).
 * Only one last changed before kick-off counts, so nobody can edit it after the match. Players
 * who are Out are dropped, like those who left the Team (Spec 22). In a tournament, so are those who
 * have already played for another Team, also from a Lineup the Captain submitted. Someone in both
 * Teams of the match plays for the one whose Captain submitted first (Spec 26).
 * Safe to run at any time and more than once: at kick-off as a lifecycle job, and again
 * before a result is verified, in case the worker was down.
 */
export async function keepLineupsAtKickOff(
  matchId: string,
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<{ keptTeamIds: string[] }> {
  const execute = async (currentTx: RepositoryContext) => {
    const keptTeamIds: string[] = [];
    await repo.lockMatch(matchId, currentTx);
    const match = await repo.findMatchById(matchId, currentTx);
    if (!match || now < match.startAt || SETTLED.includes(match.status)) return { keptTeamIds };

    const tournament = await lockTournamentLineups(match, now, currentTx);
    const current = await repo.findCurrentLineupsByMatchId(matchId, currentTx);
    const sides = [
      { teamId: match.homeTeamId, captainId: match.homeCaptainId },
      { teamId: match.awayTeamId, captainId: match.awayCaptainId },
    ].map((side) => ({ ...side, submitted: current.find((snapshot) => snapshot.teamId === side.teamId) }));
    const submittedAt = ({ submitted }: (typeof sides)[number]) => submitted?.submittedAt.getTime() ?? Infinity;
    // Two saved Lineups are kept in the order home, away: Infinity isn't less than itself.
    if (submittedAt(sides[1]!) < submittedAt(sides[0]!)) sides.reverse();
    for (const { teamId, captainId, submitted } of sides) {
      const taken = playersOfOtherTeams(tournament, teamId);
      if (submitted) {
        await repo.removeLineupPlayers([submitted.id], [...taken], currentTx);
        const userIds = submitted.players.map((player) => player.userId).filter((userId) => !taken.has(userId));
        await settlePlayers(tournament, { teamId, userIds }, currentTx);
        continue;
      }
      const saved = await teamsService.getSavedLineup(teamId, match.format as FormatCode, currentTx);
      if (!saved || saved.updatedAt >= match.startAt) continue;
      const out = await repliesService.getOutPlayerIds(matchId, teamId, currentTx);
      const players = saved.slots.filter((slot) => !out.has(slot.userId) && !taken.has(slot.userId));
      if (players.length === 0) continue;

      // Written directly: submitting refuses after kick-off and requires a full Lineup.
      await repo.createLineupSnapshot(
        {
          matchId,
          teamId,
          formationCode: saved.formationCode,
          source: "SAVED_LINEUP",
          submittedById: captainId,
          players,
        },
        currentTx,
      );
      const userIds = players.map((player) => player.userId);
      await settlePlayers(tournament, { teamId, userIds }, currentTx);
      keptTeamIds.push(teamId);
    }
    return { keptTeamIds };
  };
  return tx ? execute(tx) : withTransaction(execute);
}

/**
 * A tournament match whose Teams were only known after its time may never have been played, so
 * nobody has played for a Team there yet. It keeps its Lineups with its result, or at kick-off
 * once it's moved.
 */
export const wasKnownInTime = (match: { startAt: Date; createdAt: Date }) => match.createdAt <= match.startAt;

/** When each match still to be played or verified keeps its Lineups. */
export async function getActiveLineupLocks(
  tx?: RepositoryContext,
): Promise<{ resourceId: string; deadline: Date }[]> {
  const matches = await repo.findActiveMatchesForReconciliation(tx);
  return matches
    .filter((match) => !match.booking.tournamentMatchId || wasKnownInTime(match))
    .map((match) => ({ resourceId: match.id, deadline: match.startAt }));
}
