import { TOURNAMENT_MIN_TEAMS, tournamentStageName, type TournamentPlaces } from "@footconnect/shared";
import type { RepositoryContext } from "../../lib/transaction";
import * as notificationsService from "../notifications/notifications.service";
import * as teamsService from "../teams/teams.service";
import { findAcceptedTeamIds } from "./entries/entries.repository";
import { teamIdsOf } from "./pairings";
import type { TournamentRecord } from "./tournaments.repository";

/**
 * Who is told about a tournament (Spec 26). The messages about its opening and its draw work out
 * their recipients when they are sent. The others go to the Captains of the moment they are recorded.
 * Those about one match are in `match-messages.ts` of the matches module.
 */

const openedKey = (tournamentId: string) => `tournament:opened:${tournamentId}`;
export const drawnKey = (tournamentId: string) => `tournament:drawn:${tournamentId}`;
const cancelledKey = (tournamentId: string) => `tournament:cancelled:${tournamentId}`;
const entryKeyPrefix = (event: notificationsService.EntryEvent, entryId: string) => `${event}:${entryId}:`;

/** Tells the Captains it can interest. Call it as the tournament is published. */
export async function announceOpening(tournamentId: string, tx: RepositoryContext): Promise<void> {
  const payload: notificationsService.TournamentOpenedPayload = { tournamentId };
  await notificationsService.recordOutboxEvent(openedKey(tournamentId), "tournament.opened", payload, tx);
}

/** Tells one person about a Player's tournament. */
async function tellOne(
  { id: tournamentId, name: tournamentName }: { id: string; name: string },
  recipientUserId: string,
  event: notificationsService.PlayerTournamentEvent,
  eventKey: string,
  tx: RepositoryContext,
): Promise<void> {
  const payload: notificationsService.PlayerTournamentPayload = { tournamentId, tournamentName, recipientUserId, ...event };
  await notificationsService.recordOutboxEvent(eventKey, event.eventType, payload, tx);
}

/** Each of these happens once to a proposal, except an offer, so its time is in the key. */
export const proposalKey = (
  event: notificationsService.PlayerTournamentEvent["eventType"],
  tournamentId: string,
  at: Date,
) => `${event}:${tournamentId}${event === "tournament.offered" ? `:${at.getTime()}` : ""}`;

/** Tells one of the two about a Player's tournament while it is a proposal. */
export function announceProposal(
  tournament: { id: string; name: string },
  recipientUserId: string,
  event: notificationsService.PlayerTournamentEvent,
  now: Date,
  tx: RepositoryContext,
): Promise<void> {
  return tellOne(tournament, recipientUserId, event, proposalKey(event.eventType, tournament.id, now), tx);
}

/** A Pitch Owner who hosts sees in the dashboard what a Player has to be told. */
const isHostedByPlayer = ({ hostId, pitchOwnerId }: TournamentRecord) => hostId !== pitchOwnerId;

/** Tells a Player who hosts that a Team waits for their answer. A Team can ask again, so each time counts. */
export async function announceAsked(
  tournament: TournamentRecord,
  { id, teamName }: { id: string; teamName: string },
  now: Date,
  tx: RepositoryContext,
): Promise<void> {
  if (!isHostedByPlayer(tournament)) return;
  const event = { eventType: "tournament.entry_asked", teamName } as const;
  await tellOne(tournament, tournament.hostId, event, `${event.eventType}:${id}:${now.getTime()}`, tx);
}

/** Tells a Player who hosts that entries have closed, and what happens by `deadline`. Once for each closing date. */
export async function announceEntriesClosed(
  tournament: TournamentRecord,
  { teams, deadline }: { teams: number; deadline: Date },
  tx: RepositoryContext,
): Promise<void> {
  if (!isHostedByPlayer(tournament)) return;
  const event = {
    eventType: "tournament.entries_closed",
    teams,
    minTeams: TOURNAMENT_MIN_TEAMS[tournament.places as TournamentPlaces],
    deadline: deadline.toISOString(),
  } as const;
  const key = `${event.eventType}:${tournament.id}:${tournament.closesAt.getTime()}`;
  await tellOne(tournament, tournament.hostId, event, key, tx);
}

/** The Host deleted their account. Tells the Pitch Owner, who is the Host now, and the Captains of the Teams in it. */
export async function announceNewHost(tournament: TournamentRecord, tx: RepositoryContext): Promise<void> {
  const { id, pitchOwnerId } = tournament;
  await tellOne(tournament, pitchOwnerId, { eventType: "tournament.host_left" }, `tournament.host_left:${id}`, tx);
  const eventType = "tournament.host_changed";
  for (const captainId of await teamsService.getCaptainsOf(await findAcceptedTeamIds(id, tx), tx)) {
    await tellOne(tournament, captainId, { eventType }, `${eventType}:${id}:${captainId}`, tx);
  }
}

/**
 * Tells the Team's Captain what became of its Entry, and returns them. A Team can enter again, so
 * each time counts.
 */
export async function announceEntry(
  { id: tournamentId, name: tournamentName }: TournamentRecord,
  entry: { id: string; teamId: string },
  event: notificationsService.EntryEvent,
  now: Date,
  tx: RepositoryContext,
  reason?: string,
): Promise<string[]> {
  const recipientUserIds = await teamsService.getCaptainsOf([entry.teamId], tx);
  const payload: notificationsService.TournamentEntryPayload = {
    tournamentId,
    tournamentName,
    teamId: entry.teamId,
    reason,
    recipientUserIds,
  };
  await notificationsService.recordOutboxEvent(`${entryKeyPrefix(event, entry.id)}${now.getTime()}`, event, payload, tx);
  return recipientUserIds;
}

/** The Captains and the Pitch Owner keep these messages, without what a Host who left gave as the reason. */
export function eraseReasonsTold(
  { cancelledIds, removedEntryIds }: { cancelledIds: string[]; removedEntryIds: string[] },
  tx: RepositoryContext,
): Promise<void> {
  const removals = removedEntryIds.map((id) => entryKeyPrefix("tournament.entry_removed", id));
  return notificationsService.eraseReasons([...cancelledIds.map(cancelledKey), ...removals], tx);
}

/**
 * Tells the Captains of the Teams in it, and returns who was told. A Player's tournament has two
 * more to tell, the Host and the Pitch Owner, unless they cancelled it. Without an actor, FootConnect
 * did. Nobody hears any more that it opened, or of a draw they haven't been told about. Call it
 * before its matches are cancelled.
 */
export async function announceCancellation(
  tournament: TournamentRecord,
  reason: string,
  tx: RepositoryContext,
  actorId: string | null,
): Promise<string[]> {
  const { id, name, hostId, pitchOwnerId } = tournament;
  await notificationsService.withdrawOutboxEvents([openedKey(id), drawnKey(id)], new Date(), tx);
  const captainIds = await teamsService.getCaptainsOf(await findAcceptedTeamIds(id, tx), tx);
  const concerned = new Set([...captainIds, ...(isHostedByPlayer(tournament) ? [hostId, pitchOwnerId] : [])]);
  const recipientUserIds = [...concerned].filter((userId) => userId !== actorId);
  const payload: notificationsService.TournamentCancelledPayload = {
    tournamentId: id,
    tournamentName: name,
    reason,
    recipientUserIds,
  };
  await notificationsService.recordOutboxEvent(cancelledKey(id), "tournament.cancelled", payload, tx);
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
