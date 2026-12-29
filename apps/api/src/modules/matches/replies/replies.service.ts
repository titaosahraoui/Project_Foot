import type {
  MatchReply as MatchReplyDto,
  MatchReplyAnswer,
  MatchReplyCounts,
  MatchTeamReplies,
  ViewerMatchReplies,
} from "@footconnect/shared";
import type { MatchReply } from "@prisma/client";
import { withTransaction, type RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as teamsService from "../../teams/teams.service";
import { tellCaptainPlayerIsOut } from "../match-messages";
import { findMatchById, lockMatch } from "../matches.repository";
import * as repo from "./replies.repository";

const toReply = (reply: MatchReply | undefined): MatchReplyDto | null =>
  reply
    ? {
        answer: reply.answer,
        setByCaptain: reply.setById !== reply.userId,
        updatedAt: reply.updatedAt.toISOString(),
      }
    : null;

/** Only the Players in the Team now count: `replies` can hold those of Players who left. */
function toTeamReplies(
  matchId: string,
  teamId: string,
  players: teamsService.TeamPlayer[],
  replies: MatchReply[],
): MatchTeamReplies {
  const byPlayer = new Map(
    replies
      .filter((reply) => reply.matchId === matchId && reply.teamId === teamId)
      .map((reply) => [reply.userId, reply]),
  );
  const counts: MatchReplyCounts = { in: 0, out: 0, noReply: 0 };
  for (const { userId } of players) {
    const answer = byPlayer.get(userId)?.answer;
    counts[answer === "IN" ? "in" : answer === "OUT" ? "out" : "noReply"] += 1;
  }
  return {
    matchId,
    teamId,
    counts,
    players: players.map((player) => ({ ...player, reply: toReply(byPlayer.get(player.userId)) })),
  };
}

/** Only a Team's own Players may know its Replies: the match's Captains too must still be in it. */
function assertInTeam(players: teamsService.TeamPlayer[] | undefined, actorId: string) {
  if (!players?.some((player) => player.userId === actorId)) {
    throw new HttpError(403, "Only a Team's own Players can see its Replies", "FORBIDDEN");
  }
  return players;
}

const matchNotFound = () => new HttpError(404, "Match not found", "NOT_FOUND");

export async function getTeamReplies(
  actorId: string,
  matchId: string,
  teamId: string,
): Promise<MatchTeamReplies> {
  const match = await findMatchById(matchId);
  if (!match) throw matchNotFound();
  const teamIds = [match.homeTeamId, match.awayTeamId].filter((id) => id === teamId);
  const players = assertInTeam((await teamsService.getTeamPlayers(teamIds)).get(teamId), actorId);
  return toTeamReplies(matchId, teamId, players, await repo.findReplies([matchId], [teamId]));
}

/** Sets a Player's Reply until kick-off: their own, or as the match's Captain a teammate's. */
export async function setReply(
  actorId: string,
  matchId: string,
  teamId: string,
  playerId: string,
  answer: MatchReplyAnswer,
): Promise<MatchTeamReplies> {
  return withTransaction(async (tx) => {
    const found = await findMatchById(matchId, tx);
    if (!found) throw matchNotFound();

    // The Teams first, then the match, in the order an account deletion takes them.
    const teamIds = [found.homeTeamId, found.awayTeamId];
    await teamsService.lockTeams(teamIds, tx);
    // The kick-off job takes the same lock, so an answer is either in time for it or refused.
    await lockMatch(matchId, tx);
    const match = (await findMatchById(matchId, tx)) ?? found;

    const teamPlayers = await teamsService.getTeamPlayers(teamIds, tx);
    const players = assertInTeam(teamPlayers.get(teamId), actorId);
    const captainId = teamId === match.homeTeamId ? match.homeCaptainId : match.awayCaptainId;
    if (actorId !== playerId && actorId !== captainId) {
      throw new HttpError(403, "Only the Captain can answer for another Player", "FORBIDDEN");
    }
    if (!players.some((player) => player.userId === playerId)) {
      throw new HttpError(404, "This Player isn't in the Team", "NOT_FOUND");
    }
    // Read after the lock: waiting for it can last past kick-off.
    const now = new Date();
    if (match.status !== "SCHEDULED" || now >= match.startAt) {
      throw new HttpError(409, "This match no longer takes Replies", "CONFLICT");
    }

    const before = await repo.findReplies([matchId], teamIds, tx);
    await repo.saveReply({ matchId, teamId, userId: playerId, answer, setById: actorId }, tx);
    if (answer === "IN") {
      // Saved as the Player's own Out, so it doesn't tell the other Team who answered here.
      const otherTeamId = teamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId;
      await repo.withdrawIn(matchId, otherTeamId, playerId, tx);
      if (teamPlayers.get(otherTeamId)?.some((player) => player.userId === playerId)) {
        await repo.addOutIfNoReply(matchId, otherTeamId, playerId, tx);
      }
    }

    const after = await repo.findReplies([matchId], teamIds, tx);
    const isOut = (replies: MatchReply[], id: string) =>
      replies.some((r) => r.teamId === id && r.userId === playerId && r.answer === "OUT");
    for (const side of [
      { teamId: match.homeTeamId, captainId: match.homeCaptainId },
      { teamId: match.awayTeamId, captainId: match.awayCaptainId },
    ]) {
      if (isOut(before, side.teamId) || !isOut(after, side.teamId)) continue;
      const sidePlayers = teamPlayers.get(side.teamId) ?? [];
      await tellCaptainPlayerIsOut(match, { ...side, players: sidePlayers }, { playerId, actorId }, now, tx);
    }
    return toTeamReplies(matchId, teamId, players, after);
  });
}

/**
 * For each match, the viewer's own Reply and their Team's counts: one entry for each of its Teams
 * they are in now. A match with neither is missing.
 */
export async function getViewerReplies(
  viewerId: string,
  matches: { id: string; homeTeamId: string; awayTeamId: string }[],
): Promise<Map<string, ViewerMatchReplies[]>> {
  const teamPlayers = await teamsService.getTeamPlayers([
    ...new Set(matches.flatMap((match) => [match.homeTeamId, match.awayTeamId])),
  ]);
  const viewerTeams = new Map(
    [...teamPlayers].filter(([, players]) => players.some((player) => player.userId === viewerId)),
  );
  if (viewerTeams.size === 0) return new Map();

  const replies = await repo.findReplies(matches.map((match) => match.id), [...viewerTeams.keys()]);
  return new Map(
    matches.flatMap((match) => {
      const entries = [match.homeTeamId, match.awayTeamId].flatMap((teamId) => {
        const players = viewerTeams.get(teamId);
        if (!players) return [];
        const team = toTeamReplies(match.id, teamId, players, replies);
        const reply = team.players.find((player) => player.userId === viewerId)?.reply ?? null;
        return [{ teamId, reply, counts: team.counts }];
      });
      return entries.length > 0 ? [[match.id, entries] as const] : [];
    }),
  );
}

/** The Players who are Out of a match for a Team. */
export async function getOutPlayerIds(
  matchId: string,
  teamId: string,
  tx: RepositoryContext,
): Promise<Set<string>> {
  const replies = await repo.findReplies([matchId], [teamId], tx);
  return new Set(replies.filter((reply) => reply.answer === "OUT").map((reply) => reply.userId));
}

export function deleteRepliesOf(userId: string, tx: RepositoryContext): Promise<void> {
  return repo.deleteRepliesOf(userId, tx);
}
