import { tournamentStageName } from "@footconnect/shared";
import type { RepositoryContext } from "../../lib/transaction";
import * as notificationsService from "../notifications/notifications.service";
import * as teamsService from "../teams/teams.service";
import { findAcceptedTeamIds } from "./entries/entries.repository";
import { teamIdsOf } from "./pairings";
import type { TournamentRecord } from "./tournaments.repository";

/**
 * Who is told about a tournament (Spec 26). Each message works out its recipients when it is sent,
 * except a cancellation, whose matches then leave out whom it told.
 * Those about one match are in `match-messages.ts` of the matches module.
 */

const openedKey = (tournamentId: string) => `tournament:opened:${tournamentId}`;
export const drawnKey = (tournamentId: string) => `tournament:drawn:${tournamentId}`;

/** Tells the Captains it can interest. Call it as the tournament is published. */
export async function announceOpening(tournament: TournamentRecord, tx: RepositoryContext): Promise<void> {
  const { id, name, city, format, closesAt, matches } = tournament;
  const payload: notificationsService.TournamentOpenedPayload = {
    tournamentId: id,
    tournamentName: name,
    city,
    format,
    startAt: new Date(Math.min(...matches.map((match) => match.startAt.getTime()))).toISOString(),
    closesAt: closesAt.toISOString(),
  };
  await notificationsService.recordOutboxEvent(openedKey(id), "tournament.opened", payload, tx);
}

/** Tells the Team's Captain what became of its Entry. A Team can enter again, so each time counts. */
export async function announceEntry(
  { id: tournamentId, name: tournamentName }: TournamentRecord,
  entry: { id: string; teamId: string },
  event: notificationsService.EntryEvent,
  now: Date,
  tx: RepositoryContext,
  reason?: string,
): Promise<void> {
  const payload: notificationsService.TournamentEntryPayload = {
    tournamentId,
    tournamentName,
    teamId: entry.teamId,
    reason,
  };
  await notificationsService.recordOutboxEvent(`${event}:${entry.id}:${now.getTime()}`, event, payload, tx);
}

/**
 * Tells the Captains of the Teams in it, and returns them. Nobody hears any more that it opened, or
 * of a draw they haven't been told about. Call it before its matches are cancelled.
 */
export async function announceCancellation(
  { id, name }: TournamentRecord,
  reason: string,
  tx: RepositoryContext,
): Promise<string[]> {
  await notificationsService.withdrawOutboxEvents([openedKey(id), drawnKey(id)], new Date(), tx);
  const recipientUserIds = await teamsService.getCaptainsOf(await findAcceptedTeamIds(id, tx), tx);
  const payload: notificationsService.TournamentCancelledPayload = {
    tournamentId: id,
    tournamentName: name,
    reason,
    recipientUserIds,
  };
  await notificationsService.recordOutboxEvent(`tournament:cancelled:${id}`, "tournament.cancelled", payload, tx);
  return recipientUserIds;
}

/** One message for each Player, in place of "Are you in?" for each group match. */
export async function announceDraw(tournament: TournamentRecord, tx: RepositoryContext): Promise<void> {
  const { id, name } = tournament;
  const groupMatches = tournament.matches
    .filter((match) => match.stage === "GROUP")
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  const payload: notificationsService.TournamentDrawnPayload = {
    tournamentId: id,
    tournamentName: name,
    teams: teamIdsOf(tournament).map((teamId) => {
      const own = groupMatches.filter((match) => match.homeTeamId === teamId || match.awayTeamId === teamId);
      return {
        teamId,
        stageName: tournamentStageName(own[0]!),
        matches: own.map(({ homeTeamId, homeTeam, awayTeam, startAt }) => ({
          opponentTeamName: (homeTeamId === teamId ? awayTeam : homeTeam)!.name,
          startAt: startAt.toISOString(),
        })),
      };
    }),
  };
  await notificationsService.recordOutboxEvent(drawnKey(id), "tournament.drawn", payload, tx);
}
