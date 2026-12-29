import type { FormatCode, MatchStatus } from "@footconnect/shared";
import { withTransaction, type RepositoryContext } from "../../lib/transaction";
import * as teamsService from "../teams/teams.service";
import * as repo from "./matches.repository";
import * as repliesService from "./replies/replies.service";

/** Not played, or already verified with the Lineups it had. */
const SETTLED: readonly MatchStatus[] = ["CANCELLED", "NO_SHOW", "VERIFIED"];

/**
 * From kick-off, keeps the saved Lineup of each Team whose Captain submitted none (Spec 17).
 * Only one last changed before kick-off counts, so nobody can edit it after the match. Players
 * who are Out are dropped, like those who left the Team (Spec 22).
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

    const current = await repo.findCurrentLineupsByMatchId(matchId, currentTx);
    for (const { teamId, captainId } of [
      { teamId: match.homeTeamId, captainId: match.homeCaptainId },
      { teamId: match.awayTeamId, captainId: match.awayCaptainId },
    ]) {
      if (current.some((snapshot) => snapshot.teamId === teamId)) continue;
      const saved = await teamsService.getSavedLineup(teamId, match.format as FormatCode, currentTx);
      if (!saved || saved.updatedAt >= match.startAt) continue;
      const out = await repliesService.getOutPlayerIds(matchId, teamId, currentTx);
      const players = saved.slots.filter((slot) => !out.has(slot.userId));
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
      keptTeamIds.push(teamId);
    }
    return { keptTeamIds };
  };
  return tx ? execute(tx) : withTransaction(execute);
}

/** When each match still to be played or verified keeps its Lineups. */
export async function getActiveLineupLocks(
  tx?: RepositoryContext,
): Promise<{ resourceId: string; deadline: Date }[]> {
  const matches = await repo.findActiveMatchesForReconciliation(tx);
  return matches.map((match) => ({ resourceId: match.id, deadline: match.startAt }));
}
