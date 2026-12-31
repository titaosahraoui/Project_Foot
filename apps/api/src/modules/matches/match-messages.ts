import {
  tournamentStageName,
  type FormatCode,
  type MatchReplyAnswer,
  type MatchTournament,
  type TournamentScoreInput,
} from "@footconnect/shared";
import { withTransaction, type RepositoryContext } from "../../lib/transaction";
import * as notificationsService from "../notifications/notifications.service";
import * as teamsService from "../teams/teams.service";
import * as tournamentsService from "../tournaments/tournaments.service";
import * as repo from "./matches.repository";
import { findReplies } from "./replies/replies.repository";

/**
 * Who is told about a match until it is played (Spec 22). Each message works out its recipients
 * when it is sent, from the Players and the Replies of that moment.
 */

const hoursBefore = (date: Date, hours: number) => new Date(date.getTime() - hours * 3_600_000);

const matchReminderAt = (startAt: Date) => hoursBefore(startAt, 2);

/** 24 hours before kick-off, or null when the match was scheduled less than 30 hours before it. */
function replyReminderAt({ startAt, createdAt }: { startAt: Date; createdAt: Date }): Date | null {
  return createdAt > hoursBefore(startAt, 30) ? null : hoursBefore(startAt, 24);
}

/** When each message that waits for its time is sent. */
export function messageTimes(match: { startAt: Date; createdAt: Date }) {
  return { matchReminder: matchReminderAt(match.startAt), replyReminder: replyReminderAt(match) };
}

const scheduledKey = (matchId: string) => `match:scheduled:${matchId}`;
const replyReminderKey = (matchId: string) => `match:reply-reminder:${matchId}`;
const matchReminderKey = (matchId: string) => `match:reminder:${matchId}`;
const repliesKey = (matchId: string) => `match:replies:${matchId}:`;
const movedKey = (matchId: string) => `match:moved:${matchId}:`;

/** What the keys of a match's reminders start with. */
export const reminderKeys = (matchId: string) => [
  replyReminderKey(matchId),
  matchReminderKey(matchId),
  repliesKey(matchId),
];

/** Each match with both its Teams, and of each Team its Players now and their Replies. */
async function withSides(matches: repo.MatchWithDetail[], tx: RepositoryContext) {
  const teamIds = [...new Set(matches.flatMap(({ homeTeamId, awayTeamId }) => [homeTeamId, awayTeamId]))];
  const teamPlayers = await teamsService.getTeamPlayers(teamIds, tx);
  const replies = await findReplies(matches.map(({ id }) => id), teamIds, tx);
  return matches.map((match) => {
    const { homeTeam, awayTeam, homeCaptainId, awayCaptainId } = match;
    const own = replies.filter((reply) => reply.matchId === match.id);
    const sides = [
      { teamId: homeTeam.id, captainId: homeCaptainId, opponentTeamName: awayTeam.name },
      { teamId: awayTeam.id, captainId: awayCaptainId, opponentTeamName: homeTeam.name },
    ].map((side) => ({
      ...side,
      players: (teamPlayers.get(side.teamId) ?? []).map(({ userId }) => ({
        userId,
        answer: own.find((r) => r.teamId === side.teamId && r.userId === userId)?.answer ?? null,
      })),
    }));
    return { match, sides };
  });
}

const getSides = async (match: repo.MatchWithDetail, tx: RepositoryContext) => (await withSides([match], tx))[0]!.sides;

/** The match's Captain, who sets its Lineup, or the Team's once they have left it. */
async function captainToTell(
  { teamId, captainId, players }: { teamId: string; captainId: string; players: { userId: string }[] },
  tx: RepositoryContext,
): Promise<string | null> {
  if (players.some(({ userId }) => userId === captainId)) return captainId;
  return players.length > 0 ? teamsService.getActiveCaptainId(teamId, tx) : null;
}

export interface MatchCancellation {
  /** Null when FootConnect did it. */
  cancelledByUserId: string | null;
  /** The Team that cancelled, or null for the Pitch Owner. */
  responsibleTeamId: string | null;
  /** Who hears of it from another message. */
  toldUserIds?: string[];
}

/** Who books a match also gets the Booking's messages. Nobody does for a tournament match. */
const toldByBooking = ({ booking }: repo.MatchWithDetail) =>
  booking.tournamentMatchId ? null : booking.organizerUserId;

/** The tournament of each of these matches that has one, by match. */
export async function tournamentsOf(
  matches: repo.MatchWithDetail[],
  tx?: RepositoryContext,
): Promise<Map<string, MatchTournament>> {
  const matchIds = new Map(
    matches.flatMap(({ id, booking }) => (booking.tournamentMatchId ? [[booking.tournamentMatchId, id]] : [])),
  );
  const tournaments = await tournamentsService.getMatchTournaments([...matchIds.keys()], tx);
  return new Map([...tournaments].map(([tournamentMatchId, found]) => [matchIds.get(tournamentMatchId)!, found]));
}

const toScheduledPayload = (
  match: repo.MatchWithDetail,
  tournament?: MatchTournament,
): notificationsService.MatchScheduledPayload => ({
  matchId: match.id,
  startAt: match.startAt.toISOString(),
  pitchName: match.booking.pitch.name,
  organizerUserId: toldByBooking(match),
  sides: [
    { teamId: match.homeTeamId, opponentTeamName: match.awayTeam.name },
    { teamId: match.awayTeamId, opponentTeamName: match.homeTeam.name },
  ],
  tournament: tournament && { name: tournament.name, stageName: tournamentStageName(tournament) },
});

/** Asks every Player whom "Booking confirmed" doesn't reach. Call it as the match is scheduled. */
export async function announceMatch(matchId: string, tx?: RepositoryContext): Promise<void> {
  const match = await repo.findMatchDetailById(matchId, tx);
  if (!match) return;
  await notificationsService.recordOutboxEvent(scheduledKey(matchId), "match.scheduled", toScheduledPayload(match), tx);
}

/** The same for tournament matches scheduled together. The draw has a message of its own instead. */
export async function announceMatches(matchIds: string[], tx: RepositoryContext): Promise<void> {
  if (matchIds.length === 0) return;
  const matches = await repo.findMatchDetailsByIds(matchIds, tx);
  const tournaments = await tournamentsOf(matches, tx);
  await notificationsService.recordOutboxEvents(
    "match.scheduled",
    matches.map((match) => ({
      eventKey: scheduledKey(match.id),
      payload: toScheduledPayload(match, tournaments.get(match.id)),
    })),
    tx,
  );
}

/** Tells the Captains, and the Players who aren't Out, the new time and Pitch. Call it once they are saved. */
export async function announceMove(matchId: string, reason: string, now: Date, tx: RepositoryContext): Promise<void> {
  const match = (await repo.findMatchDetailById(matchId, tx))!;
  const sides: notificationsService.MatchMovedPayload["sides"] = [];
  for (const side of await getSides(match, tx)) {
    const captainId = await captainToTell(side, tx);
    const told = side.players.filter(({ userId, answer }) => answer !== "OUT" || userId === captainId);
    sides.push({ opponentTeamName: side.opponentTeamName, userIds: told.map(({ userId }) => userId) });
  }
  const payload: notificationsService.MatchMovedPayload = {
    matchId,
    startAt: match.startAt.toISOString(),
    pitchName: match.booking.pitch.name,
    reason,
    sides,
  };
  await notificationsService.recordOutboxEvent(`${movedKey(matchId)}${now.getTime()}`, "match.moved", payload, tx);
}

/** Tells both Captains the score the Pitch Owner entered, which counts already, and until when to dispute it. */
export async function announceTournamentScore(
  matchId: string,
  { homeScore, awayScore, shootout }: TournamentScoreInput,
  disputeBy: Date,
  tx: RepositoryContext,
): Promise<void> {
  const { homeTeam, awayTeam, homeCaptainId, awayCaptainId } = (await repo.findMatchDetailById(matchId, tx))!;
  const payload: notificationsService.ScoreEnteredPayload = {
    matchId,
    homeTeamName: homeTeam.name,
    awayTeamName: awayTeam.name,
    homeScore,
    awayScore,
    shootout,
    recipientUserIds: [homeCaptainId, awayCaptainId],
    disputeBy: disputeBy.toISOString(),
  };
  await notificationsService.recordOutboxEvent(`score:entered:${matchId}`, "score.entered", payload, tx);
}

/** The message about the draw is how Players first heard of a group match. */
const drawKeys = (tournament?: MatchTournament) =>
  tournament?.stage === "GROUP" ? [tournamentsService.drawnKey(tournament.id)] : [];

/**
 * Tells everyone who heard about these matches and isn't Out, except whom "Booking cancelled" or
 * another message tells, and whoever cancelled. Call it as the matches are cancelled.
 */
export async function announceCancellations(
  matchIds: string[],
  { cancelledByUserId, responsibleTeamId, toldUserIds = [] }: MatchCancellation,
  tx: RepositoryContext,
): Promise<void> {
  const matches = await repo.findMatchDetailsByIds(matchIds, tx);
  // A Player who joined since the match was scheduled may only have heard that it was moved.
  const moves = await notificationsService.getEventKeys(matchIds.map(movedKey), tx);
  // Nobody who hasn't been asked yet needs to hear about it at all.
  await notificationsService.withdrawOutboxEvents([...matchIds.map(scheduledKey), ...moves], new Date(), tx);
  await notificationsService.dropPushesAboutMatches(matchIds, tx);

  const cancelled = await withSides(matches, tx);
  const tournaments = await tournamentsOf(matches, tx);
  const toTell = cancelled.flatMap(({ match, sides }) =>
    sides.flatMap(({ teamId, captainId, players }) =>
      players
        .filter(({ userId, answer }) => answer !== "OUT" && !toldUserIds.includes(userId))
        .map(({ userId, answer }) => ({
          teamId,
          userId,
          isExpected: answer === "IN" || userId === captainId,
          matchId: match.id,
          eventKeys: [
            scheduledKey(match.id),
            replyReminderKey(match.id),
            matchReminderKey(match.id),
            ...drawKeys(tournaments.get(match.id)),
            ...moves.filter((key) => key.startsWith(movedKey(match.id))),
          ],
        })),
    ),
  );
  const wereAsked = await notificationsService.wereNotified(toTell, tx);
  const told = toTell.filter(({ isExpected }, i) => isExpected || wereAsked[i]);

  await notificationsService.recordOutboxEvents(
    "match.cancelled",
    cancelled.map(({ match, sides }) => {
      const payload: notificationsService.MatchCancelledPayload = {
        matchId: match.id,
        startAt: match.startAt.toISOString(),
        pitchName: match.booking.pitch.name,
        organizerUserId: toldByBooking(match),
        cancelledByUserId,
        responsibleTeamId,
        sides: sides.map(({ teamId, opponentTeamName }) => ({
          teamId,
          opponentTeamName,
          userIds: told.filter((t) => t.matchId === match.id && t.teamId === teamId).map(({ userId }) => userId),
        })),
      };
      return { eventKey: `match:cancelled:${match.id}`, payload };
    }),
    tx,
  );
}

/** Runs `send` for a match still to be played. Cancelling it, or saving a Reply, waits until it is done. */
async function withScheduledMatch(
  matchId: string,
  clock: () => Date,
  send: (match: repo.MatchWithDetail, now: Date, tx: RepositoryContext) => Promise<void>,
): Promise<void> {
  await withTransaction(async (tx) => {
    const found = await repo.findMatchById(matchId, tx);
    if (!found) return;
    // The Teams first, then the match, in the order an account deletion takes them.
    await teamsService.lockTeams([found.homeTeamId, found.awayTeamId], tx);
    await repo.lockMatch(matchId, tx);
    const now = clock(); // kick-off can pass while waiting for the lock
    const match = await repo.findMatchDetailById(matchId, tx);
    if (match?.status === "SCHEDULED") await send(match, now, tx);
  });
}

/**
 * 24 hours before kick-off, asks the Players with no Reply again, and tells each Captain who is
 * coming. A late one is still sent, until the match reminder takes over.
 */
export function sendReplyReminder(matchId: string, clock: () => Date = () => new Date()): Promise<void> {
  return withScheduledMatch(matchId, clock, async (match, now, tx) => {
    const times = messageTimes(match);
    if (!times.replyReminder || now < times.replyReminder || now >= times.matchReminder) return;

    const deadline = match.startAt.toISOString();
    const sides = await getSides(match, tx);
    await notificationsService.sendReminder(
      replyReminderKey(matchId),
      {
        eventType: "match.reply_reminder",
        matchId,
        deadline,
        pitchName: match.booking.pitch.name,
        recipients: sides.flatMap(({ players, opponentTeamName }) =>
          players.filter(({ answer }) => answer === null).map(({ userId }) => ({ userId, opponentTeamName })),
        ),
      },
      now,
      tx,
    );
    for (const side of sides) {
      const { teamId, players } = side;
      const recipientUserId = await captainToTell(side, tx);
      if (!recipientUserId) continue;
      const count = (answer: MatchReplyAnswer | null) =>
        players.filter((player) => player.answer === answer).length;
      await notificationsService.sendReminder(
        `${repliesKey(matchId)}${teamId}`,
        {
          eventType: "match.replies",
          matchId,
          deadline,
          recipientUserId,
          counts: { in: count("IN"), out: count("OUT"), noReply: count(null) },
        },
        now,
        tx,
      );
    }
  });
}

/** 2 hours before kick-off, tells everyone who isn't Out. A late one is still sent before kick-off. */
export function sendMatchReminder(matchId: string, clock: () => Date = () => new Date()): Promise<void> {
  return withScheduledMatch(matchId, clock, async (match, now, tx) => {
    if (now < matchReminderAt(match.startAt) || now >= match.startAt) return;
    const sides = await getSides(match, tx);
    await notificationsService.sendReminder(
      matchReminderKey(matchId),
      {
        eventType: "match.reminder",
        matchId,
        deadline: match.startAt.toISOString(),
        pitchName: match.booking.pitch.name,
        recipientUserIds: sides.flatMap(({ players }) =>
          players.filter(({ answer }) => answer !== "OUT").map(({ userId }) => userId),
        ),
      },
      now,
      tx,
    );
  });
}

/**
 * Tells the Captain that a Player of their Lineup went Out: the one set for the match, or
 * the saved one if none is set. Not about themselves, nor about what they answered for the Player.
 * Lock the match first, and call it only when the Reply becomes Out.
 */
export async function tellCaptainPlayerIsOut(
  match: { id: string; format: string; startAt: Date },
  side: {
    teamId: string;
    captainId: string;
    /** Who is in the Team now. */
    players: teamsService.TeamPlayer[];
  },
  { playerId, actorId }: { playerId: string; actorId: string },
  now: Date,
  tx: RepositoryContext,
): Promise<void> {
  const { teamId, players } = side;
  const player = players.find(({ userId }) => userId === playerId);
  if (!player) return;
  const recipientUserId = await captainToTell(side, tx);
  if (!recipientUserId || recipientUserId === playerId || recipientUserId === actorId) return;

  const submitted = (await repo.findCurrentLineupsByMatchId(match.id, tx)).find((l) => l.teamId === teamId);
  const lineup =
    submitted?.players ?? (await teamsService.getSavedLineup(teamId, match.format as FormatCode, tx))?.slots;
  if (!lineup?.some((slot) => slot.userId === playerId)) return;

  await notificationsService.sendReminder(
    // Each time they go Out, as the Captain may have counted on them again.
    `${notificationsService.playerOutKey(playerId)}${match.id}:${teamId}:${now.getTime()}`,
    {
      eventType: "match.player_out",
      matchId: match.id,
      deadline: match.startAt.toISOString(),
      recipientUserId,
      playerName: player.displayName,
    },
    now,
    tx,
  );
}

// ---- Jobs to queue again when the worker starts ----

export async function getActiveReplyReminders(
  now: Date = new Date(),
): Promise<{ resourceId: string; deadline: Date }[]> {
  const matches = await repo.findActiveMatchesForReconciliation();
  return matches.flatMap((match) => {
    const { replyReminder, matchReminder } = messageTimes(match);
    return replyReminder && now < matchReminder ? [{ resourceId: match.id, deadline: replyReminder }] : [];
  });
}

export async function getActiveMatchReminders(
  now: Date = new Date(),
): Promise<{ resourceId: string; deadline: Date }[]> {
  const matches = await repo.findActiveMatchesForReconciliation();
  return matches.flatMap(({ id, startAt }) =>
    now < startAt ? [{ resourceId: id, deadline: matchReminderAt(startAt) }] : [],
  );
}
