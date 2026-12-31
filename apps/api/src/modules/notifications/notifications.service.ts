import {
  createNotificationInputSchema,
  divisionName,
  formatPitchPrice,
  listNotificationsQuerySchema,
  type CreateNotificationInput,
  type DivisionLevel,
  type ListNotificationsQuery,
  type MatchReplyCounts,
  type MarkAllNotificationsReadResult,
  type NotificationDto,
  type PaginatedNotifications,
  type PlayerPromotion,
  type Shootout,
} from "@footconnect/shared";
import { computeBackoffMs } from "../../lib/backoff";
import { withTransaction, type RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import * as teamsService from "../teams/teams.service";
import * as tournamentsService from "../tournaments/tournaments.service";
import * as usersService from "../users/users.service";
import * as repo from "./notifications.repository";
import * as pushService from "./push/push.service";

// ---------------------------------------------------------------------------
// Notifications Service (M13-T01)
// ---------------------------------------------------------------------------

function toDto(record: {
  id: string;
  recipientUserId: string;
  type: string;
  title: string;
  body: string;
  resourceType: string | null;
  resourceId: string | null;
  eventKey: string;
  readAt: Date | null;
  createdAt: Date;
}): NotificationDto {
  return {
    id: record.id,
    recipientUserId: record.recipientUserId,
    type: record.type,
    title: record.title,
    body: record.body,
    resourceType: record.resourceType,
    resourceId: record.resourceId,
    eventKey: record.eventKey,
    readAt: record.readAt,
    createdAt: record.createdAt,
  };
}

/**
 * Creates a notification, and in the same transaction the pushes that take it to the Player's phones
 * until `pushUntil`. Idempotent: repeated calls for the same (recipientUserId, eventKey) return the
 * existing notification and push nothing.
 */
export async function createNotification(
  input: CreateNotificationInput,
  tx?: RepositoryContext,
  pushUntil: Date = pushService.pushExpiry(new Date()),
): Promise<NotificationDto> {
  if (!tx) return withTransaction((newTx) => createNotification(input, newTx, pushUntil));
  const validated = createNotificationInputSchema.parse(input);
  const { notification, isNew } = await repo.createOrGetNotification(validated, tx);
  if (isNew) await pushService.queuePushes(notification, pushUntil, tx);
  return toDto(notification);
}

/**
 * Returns paginated notifications for the authenticated user, optionally filtered by unread state.
 * Only the recipient can view their own notifications.
 */
export async function getNotifications(
  actorUserId: string,
  query?: Partial<ListNotificationsQuery>,
  tx?: RepositoryContext,
): Promise<PaginatedNotifications> {
  const parsed = listNotificationsQuerySchema.parse(query ?? {});
  const { items, total, unreadCount } = await repo.findNotifications(
    {
      recipientUserId: actorUserId,
      unread: parsed.unread,
      page: parsed.page,
      pageSize: parsed.pageSize,
    },
    tx,
  );

  return {
    items: items.map(toDto),
    page: parsed.page,
    pageSize: parsed.pageSize,
    total,
    unreadCount,
  };
}

export const listNotifications = getNotifications;

/**
 * Marks a single notification as read.
 * Enforces ownership: only the recipient user can mark their notification as read.
 */
export async function markNotificationRead(
  actorUserId: string,
  notificationId: string,
  tx?: RepositoryContext,
): Promise<NotificationDto> {
  const notification = await repo.findNotificationById(notificationId, tx);
  if (!notification) {
    throw new HttpError(404, "Notification not found");
  }

  if (notification.recipientUserId !== actorUserId) {
    throw new HttpError(403, "Forbidden: you can only update your own notifications");
  }

  if (notification.readAt !== null) {
    return toDto(notification);
  }

  const updated = await repo.markNotificationRead(notificationId, new Date(), tx);
  return toDto(updated);
}

/**
 * Marks all unread notifications as read for the authenticated recipient user.
 */
export async function markAllNotificationsRead(
  actorUserId: string,
  tx?: RepositoryContext,
): Promise<MarkAllNotificationsReadResult> {
  return repo.markAllNotificationsRead(actorUserId, new Date(), tx);
}

/** How the event keys start that tell a Captain, by name, that this Player is out. */
export const playerOutKey = (playerId: string) => `match:out:${playerId}:`;

/** How the event keys start that tell a Captain, by name, that this Player joined their Team. */
export const playerJoinedKey = (playerId: string) => `team:joined:${playerId}:`;

/** Deletes every notification of a Player who deleted their account, and those that name them. */
export async function deleteNotificationsOf(userId: string, tx: RepositoryContext): Promise<void> {
  await repo.deleteNotificationsOf(userId, tx);
  await repo.deleteEvents(playerOutKey(userId), tx);
  await repo.deleteEvents(playerJoinedKey(userId), tx);
}

/** How a message ends with the reason someone gave, or without it once it is erased. */
const reasonGiven = (reason: string | undefined) => (reason ? `: “${reason}”` : ".");

/** Takes the reason out of these events and of everyone's notifications of them. */
export async function eraseReasons(eventKeyPrefixes: string[], tx: RepositoryContext): Promise<void> {
  for (const prefix of eventKeyPrefixes) {
    for (const { eventKey, reason } of await repo.takeReasons(prefix, tx)) {
      await repo.replaceEnding(eventKey, reasonGiven(reason), reasonGiven(undefined), tx);
    }
  }
}

/** For a match that was moved: its reminders name the old time, and are sent again for the new one. */
export async function forgetReminders(eventKeyPrefixes: string[], tx: RepositoryContext): Promise<void> {
  for (const prefix of eventKeyPrefixes) await repo.deleteEvents(prefix, tx);
}

/** What the Inbox already says about cancelled matches no longer reaches the phones. */
export function dropPushesAboutMatches(matchIds: string[], tx: RepositoryContext): Promise<void> {
  return pushService.dropPushesAbout("match", matchIds, tx);
}

// ---------------------------------------------------------------------------
// Transactional Outbox Service & Event Resolvers (M13-T04)
// ---------------------------------------------------------------------------

async function resolveCaptainId(teamId?: string | null): Promise<string | null> {
  if (!teamId) return null;
  try {
    const team = await teamsService.getTeam(teamId);
    return (
      team.members.find((m) => m.teamRole === "CAPTAIN" || m.role === "CAPTAIN")
        ?.userId ?? null
    );
  } catch {
    return null;
  }
}

/** The one Captain an event is for. None if their Team has no Player left. */
async function resolveOneCaptain(
  field: string,
  captainId: string | null | undefined,
  teamId: string | null | undefined,
): Promise<string[]> {
  if (captainId) return [captainId];
  if (!teamId) throw new Error(`Missing ${field} in payload`);
  // Not `resolveCaptainId`: a failed read must fail the event, so it is tried again.
  const team = await teamsService.getTeam(teamId);
  return team.members.filter((m) => m.teamRole === "CAPTAIN").map((m) => m.userId);
}

async function resolveMatchCaptains(payload: any): Promise<{
  homeCaptainId: string | null;
  awayCaptainId: string | null;
}> {
  let homeCaptainId = payload.homeCaptainId ?? null;
  let awayCaptainId = payload.awayCaptainId ?? null;
  if (!homeCaptainId && payload.homeTeamId) {
    homeCaptainId = await resolveCaptainId(payload.homeTeamId);
  }
  if (!awayCaptainId && payload.awayTeamId) {
    awayCaptainId = await resolveCaptainId(payload.awayTeamId);
  }
  return { homeCaptainId, awayCaptainId };
}

const algiersWeekday = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Algiers", weekday: "long" });
const algiersClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Algiers",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const algiersShortDay = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Algiers", weekday: "short" });
const algiersDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Algiers",
  day: "numeric",
  month: "short",
});

/** A deadline at most three days away, in Algiers time: "Sunday 21:30". */
function formatDeadline(iso: string): string {
  const date = new Date(iso);
  return `${algiersWeekday.format(date)} ${algiersClock.format(date)}`;
}

/** The day and time of a kick-off in Algiers: "Tue 20:00", with the date from six days away. */
function formatKickOff(iso: string, now: Date): string {
  const date = new Date(iso);
  const day = algiersShortDay.format(date);
  const isFarAway = date.getTime() - now.getTime() >= 6 * 24 * 3600 * 1000;
  return `${day}${isFarAway ? ` ${algiersDate.format(date)}` : ""} ${algiersClock.format(date)}`;
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** What `match.scheduled` carries. Its recipients are worked out when it is sent. */
export interface MatchScheduledPayload {
  matchId: string;
  startAt: string;
  pitchName: string;
  /** Null for a tournament match, whose Booking has no messages of its own. */
  organizerUserId: string | null;
  /** The Organizer's Team first. */
  sides: { teamId: string; opponentTeamName: string }[];
  /** For a tournament match: "Hydra Cup" and "Semi-final". */
  tournament?: { name: string; stageName: string };
}

/** What `match.moved` carries: of each Team, whom the new time and Pitch concern. */
export interface MatchMovedPayload {
  matchId: string;
  startAt: string;
  pitchName: string;
  reason: string;
  sides: { opponentTeamName: string; userIds: string[] }[];
}

/** What `score.entered` carries: the Pitch Owner's score of a tournament match, for both Captains. */
export interface ScoreEnteredPayload {
  matchId: string;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number;
  awayScore: number;
  shootout?: Shootout;
  recipientUserIds: string[];
  disputeBy: string;
}

/** What `match.cancelled` carries: of each Team, the Players who were asked and aren't Out. */
export interface MatchCancelledPayload {
  matchId: string;
  startAt: string;
  pitchName: string;
  /** Null for a tournament match, whose Booking has no messages of its own. */
  organizerUserId: string | null;
  cancelledByUserId: string | null;
  responsibleTeamId: string | null;
  /** The Organizer's Team first. */
  sides: { teamId: string; opponentTeamName: string; userIds: string[] }[];
}

/**
 * Each side with the Players its Team has now, without the Captains the Booking's own message
 * reaches: the Organizer and the opponents' Captain, except the one of `notToldTeamId`. With no
 * Organizer it reaches nobody.
 */
async function withPlayersNow<Side extends { teamId: string }>(
  organizerUserId: string | null,
  sides: Side[],
  notToldTeamId: string | null = null,
): Promise<(Side & { playerIds: string[] })[]> {
  const teams = await Promise.all(sides.map(({ teamId }) => teamsService.getTeam(teamId)));
  const opponentCaptain = teams[1]!.members.find((m) => m.teamRole === "CAPTAIN");
  const told = organizerUserId
    ? [organizerUserId, opponentCaptain?.userId].filter((_captain, i) => sides[i]!.teamId !== notToldTeamId)
    : [];
  return sides.map((side, i) => ({
    ...side,
    playerIds: teams[i]!.members.map((m) => m.userId).filter((id) => !told.includes(id)),
  }));
}

/** What a message sent while something is still ahead carries: an action's deadline, or the kick-off. */
export type ReminderEvent = { deadline: string } & (
  | {
      eventType: "match.reply_reminder";
      matchId: string;
      pitchName: string;
      recipients: { userId: string; opponentTeamName: string }[];
    }
  | {
      eventType: "match.replies";
      matchId: string;
      recipientUserId: string;
      counts: MatchReplyCounts;
    }
  | { eventType: "match.reminder"; matchId: string; pitchName: string; recipientUserIds: string[] }
  | { eventType: "match.player_out"; matchId: string; recipientUserId: string; playerName: string }
  | OneActionReminder
);

/** Reminders for one person, who still has to act by the deadline (Specs 21 and 27). */
type OneActionReminder = { recipientUserId: string } & (
  | { eventType: "challenge.reminder"; challengeId: string; challengerTeamName: string }
  | { eventType: "booking.reminder"; challengeId: string; opponentTeamName: string }
  | { eventType: "score.reminder"; matchId: string; opponentTeamName: string }
  | {
      eventType: "booking.request_reminder";
      bookingId: string;
      challengerTeamName: string;
      opponentTeamName: string;
      pitchName: string;
    }
  | {
      eventType: "tournament.proposal_reminder" | "tournament.offer_reminder";
      tournamentId: string;
      tournamentName: string;
    }
);

/** What `player.promoted` carries: one verified match, and everyone it promoted or placed. */
export interface PlayerPromotedPayload {
  matchId: string;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number;
  awayScore: number;
  players: {
    userId: string;
    kind: PlayerPromotion["kind"];
    division: DivisionLevel;
    elo: number;
    /** Left out for a first Division: it would give away the Elo that Placement hid. */
    change?: number;
  }[];
}

/** What `tournament.opened` carries. The rest is read when it is sent: the Host can change it until then. */
export interface TournamentOpenedPayload {
  tournamentId: string;
}

/**
 * What one person is told about a Player's tournament (Spec 27): its Host, the Pitch Owner or a
 * Captain. None names the Player: their account can be deleted, and these messages stay.
 */
export type PlayerTournamentEvent =
  | { eventType: "tournament.proposed"; teamName: string; pitchName: string; places: number; deadline: string }
  | { eventType: "tournament.offered"; price: { amountMinor: number; currency: "DZD" }; deadline: string }
  | { eventType: "tournament.proposal_declined"; reason: string }
  | { eventType: "tournament.entry_asked"; teamName: string }
  | { eventType: "tournament.entries_closed"; teams: number; minTeams: number; deadline: string }
  | {
      eventType:
        | "tournament.proposal_expired"
        | "tournament.offer_confirmed"
        | "tournament.offer_refused"
        | "tournament.offer_expired"
        | "tournament.host_left"
        | "tournament.host_changed";
    };
export type PlayerTournamentPayload = {
  tournamentId: string;
  tournamentName: string;
  recipientUserId: string;
} & PlayerTournamentEvent;

/** Until the Host confirms, it isn't a tournament yet, and has a page of its own. */
const ABOUT_A_PROPOSAL: readonly string[] = [
  "tournament.proposed",
  "tournament.offered",
  "tournament.proposal_declined",
  "tournament.proposal_expired",
  "tournament.offer_refused",
  "tournament.offer_expired",
] satisfies PlayerTournamentEvent["eventType"][];

/** The type, title and text of each. */
function playerTournamentMessage(event: PlayerTournamentPayload): Pick<CreateNotificationInput, "type" | "title" | "body"> {
  const name = event.tournamentName;
  switch (event.eventType) {
    case "tournament.proposed":
      return {
        type: "TOURNAMENT_PROPOSED",
        title: "A Player wants to host a tournament",
        body: `${event.teamName} wants to host ${name} at ${event.pitchName}, for ${event.places} Teams. Answer by ${formatDeadline(event.deadline)}.`,
      };
    case "tournament.offered":
      return {
        type: "TOURNAMENT_OFFERED",
        title: "You have an offer",
        body: `${name}: a time for every match, for ${formatPitchPrice(event.price)}. Answer by ${formatDeadline(event.deadline)}.`,
      };
    case "tournament.proposal_declined":
      return {
        type: "TOURNAMENT_PROPOSAL_DECLINED",
        title: "Your proposal was declined",
        body: `The Pitch Owner declined ${name}: “${event.reason}”`,
      };
    case "tournament.proposal_expired":
      return {
        type: "TOURNAMENT_PROPOSAL_EXPIRED",
        title: "Your proposal expired",
        body: `The Pitch Owner didn't answer ${name} in time. You can propose it at another Pitch.`,
      };
    case "tournament.offer_confirmed":
      return {
        type: "TOURNAMENT_OFFER_CONFIRMED",
        title: "Your offer was accepted",
        body: `The Host took your offer for ${name}. It's open for entries.`,
      };
    case "tournament.offer_refused":
      return {
        type: "TOURNAMENT_OFFER_REFUSED",
        title: "Your offer was refused",
        body: `The Host refused your offer for ${name}. Its times are free again.`,
      };
    case "tournament.offer_expired":
      return {
        type: "TOURNAMENT_OFFER_EXPIRED",
        title: "Your offer expired",
        body: `The Host didn't answer your offer for ${name} in time. Its times are free again.`,
      };
    case "tournament.entry_asked":
      return {
        type: "TOURNAMENT_ENTRY_ASKED",
        title: "A Team wants to enter",
        body: `${event.teamName} asks to enter ${name}. Answer before entries close.`,
      };
    case "tournament.entries_closed": {
      const { teams, minTeams } = event;
      const entered = `${name} has ${teams} ${teams === 1 ? "Team" : "Teams"}`;
      const by = formatDeadline(event.deadline);
      return {
        type: "TOURNAMENT_ENTRIES_CLOSED",
        ...(teams < minTeams
          ? {
              title: "Too few Teams entered",
              body: `${entered} and needs ${minTeams}. Without a later closing date, it's cancelled on ${by}.`,
            }
          : { title: "Entries are closed", body: `${entered}. Make the draw by ${by}, or FootConnect makes it.` }),
      };
    }
    case "tournament.host_left":
      return {
        type: "TOURNAMENT_HOST_LEFT",
        title: "You're the Host now",
        body: `The Player who hosted ${name} deleted their account. Its Teams, Entry Fee and prize are up to you now.`,
      };
    case "tournament.host_changed":
      return {
        type: "TOURNAMENT_HOST_CHANGED",
        title: "A new Host",
        body: `The Pitch Owner hosts ${name} now, so they collect the Entry Fee and give the prize.`,
      };
  }
}

/** What a Team's Captain is told about its Entry. */
export type EntryEvent =
  | "tournament.entry_accepted"
  | "tournament.entry_declined"
  | "tournament.entry_reopened"
  | "tournament.entry_removed";
export interface TournamentEntryPayload {
  tournamentId: string;
  tournamentName: string;
  teamId: string;
  /** Why the Team was removed. */
  reason?: string;
  /** Its Captain. */
  recipientUserIds: string[];
}

/** What `tournament.cancelled` carries. */
export interface TournamentCancelledPayload {
  tournamentId: string;
  tournamentName: string;
  /** Gone once the Player who gave it deletes their account. */
  reason?: string;
  recipientUserIds: string[];
}

/** What `tournament.drawn` carries: each Team drawn, with its group matches in order. */
export interface TournamentDrawnPayload {
  tournamentId: string;
  tournamentName: string;
  teams: { teamId: string; stageName: string; matches: { opponentTeamName: string; startAt: string }[] }[];
}

export async function resolveEventNotifications(
  eventType: string,
  payload: any,
  eventKey: string,
  now: Date = new Date(),
): Promise<CreateNotificationInput[]> {
  switch (eventType) {
    case "challenge.received": {
      const recipients = await resolveOneCaptain(
        "opponentCaptainId",
        payload.opponentCaptainId,
        payload.opponentTeamId,
      );
      const teamName = payload.challengerTeamName ?? "An opponent team";
      return recipients.map((recipientUserId) => ({
        recipientUserId,
        type: "CHALLENGE_RECEIVED",
        title: "New Match Challenge",
        body: `Team ${teamName} challenged your team to a match.`,
        resourceType: "challenge",
        resourceId: payload.challengeId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "challenge.accepted": {
      const recipients = await resolveOneCaptain(
        "organizerUserId",
        payload.organizerUserId,
        payload.challengerTeamId,
      );
      const opponentTeam = payload.opponentTeamName ?? "Opponent";
      return recipients.map((recipientUserId) => ({
        recipientUserId,
        type: "CHALLENGE_ACCEPTED",
        title: "Challenge Accepted",
        body: `Your match challenge against ${opponentTeam} was accepted!`,
        resourceType: "challenge",
        resourceId: payload.challengeId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "challenge.declined": {
      const recipients = await resolveOneCaptain(
        "organizerUserId",
        payload.organizerUserId,
        payload.challengerTeamId,
      );
      const opponentTeam = payload.opponentTeamName ?? "Opponent";
      return recipients.map((recipientUserId) => ({
        recipientUserId,
        type: "CHALLENGE_DECLINED",
        title: "Challenge Declined",
        body: `Your match challenge was declined by ${opponentTeam}.`,
        resourceType: "challenge",
        resourceId: payload.challengeId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "challenge.cancelled": {
      // The challenger cancels, unless the opponent's last Player deleted their account.
      const byOpponent =
        payload.cancelledByTeamId && payload.cancelledByTeamId === payload.opponentTeamId;
      const recipients = byOpponent
        ? await resolveOneCaptain(
            "organizerUserId",
            payload.organizerUserId,
            payload.challengerTeamId,
          )
        : await resolveOneCaptain(
            "opponentCaptainId",
            payload.opponentCaptainId,
            payload.opponentTeamId,
          );
      const teamName = payload.challengerTeamName ?? "The challenger";
      return recipients.map((recipientUserId) => ({
        recipientUserId,
        type: "CHALLENGE_CANCELLED",
        title: "Challenge Cancelled",
        body: byOpponent
          ? "Your accepted match challenge was cancelled by the other team."
          : `The match challenge from ${teamName} was cancelled.`,
        resourceType: "challenge",
        resourceId: payload.challengeId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "challenge.expired": {
      const challengerCap =
        payload.challengerCaptainId ??
        payload.organizerUserId ??
        (await resolveCaptainId(payload.challengerTeamId));
      const opponentCap =
        payload.opponentCaptainId ?? (await resolveCaptainId(payload.opponentTeamId));
      const recipients = [challengerCap, opponentCap].filter(Boolean) as string[];
      return recipients.map((recipientUserId) => ({
        recipientUserId,
        type: "CHALLENGE_EXPIRED",
        title: "Challenge Expired",
        body: "The match challenge expired without response or booking.",
        resourceType: "challenge",
        resourceId: payload.challengeId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "booking.requested": {
      const recipientUserId = payload.pitchOwnerId;
      if (!recipientUserId) throw new Error("Missing pitchOwnerId in payload");
      const pitchName = payload.pitchName ?? "your pitch";
      return [
        {
          recipientUserId,
          type: "BOOKING_REQUESTED",
          title: "New Booking Request",
          body: `New pitch booking requested for ${pitchName}.`,
          resourceType: "booking",
          resourceId: payload.bookingId,
          eventKey: `${eventKey}:${recipientUserId}`,
        },
      ];
    }
    case "booking.confirmed": {
      const pitchName = payload.pitchName ?? "the venue";
      const challengerCap =
        payload.challengerCaptainId ??
        payload.organizerUserId ??
        (await resolveCaptainId(payload.challengerTeamId));
      const opponentCap =
        payload.opponentCaptainId ?? (await resolveCaptainId(payload.opponentTeamId));
      const recipients = [challengerCap, opponentCap].filter(Boolean) as string[];
      return recipients.map((recipientUserId) => ({
        recipientUserId,
        type: "BOOKING_CONFIRMED",
        title: "Booking Confirmed",
        body: `Your booking at ${pitchName} is confirmed.`,
        resourceType: "booking",
        resourceId: payload.bookingId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "booking.declined": {
      const pitchName = payload.pitchName ?? "the venue";
      const challengerCap =
        payload.challengerCaptainId ??
        payload.organizerUserId ??
        (await resolveCaptainId(payload.challengerTeamId));
      const opponentCap =
        payload.opponentCaptainId ?? (await resolveCaptainId(payload.opponentTeamId));
      const recipients = [challengerCap, opponentCap].filter(Boolean) as string[];
      return recipients.map((recipientUserId) => ({
        recipientUserId,
        type: "BOOKING_DECLINED",
        title: "Booking Declined",
        body: `The booking request at ${pitchName} was declined.`,
        resourceType: "booking",
        resourceId: payload.bookingId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "booking.cancelled": {
      const pitchName = payload.pitchName ?? "the venue";
      const recipients: string[] = [];
      const challengerCap =
        payload.challengerCaptainId ??
        payload.organizerUserId ??
        (await resolveCaptainId(payload.challengerTeamId));
      const opponentCap =
        payload.opponentCaptainId ?? (await resolveCaptainId(payload.opponentTeamId));

      if (payload.cancelledByRole === "OWNER") {
        if (challengerCap) recipients.push(challengerCap);
        if (opponentCap) recipients.push(opponentCap);
      } else {
        if (payload.pitchOwnerId) recipients.push(payload.pitchOwnerId);
        // Either Team can cancel a confirmed Booking. The other one is told.
        const byOpponent =
          payload.responsibleTeamId && payload.responsibleTeamId === payload.opponentTeamId;
        const otherCap = byOpponent ? challengerCap : opponentCap;
        // "Match cancelled" tells the Captains of a tournament match.
        if (otherCap && !payload.isTournamentMatch) recipients.push(otherCap);
      }
      return Array.from(new Set(recipients)).map((recipientUserId) => ({
        recipientUserId,
        type: "BOOKING_CANCELLED",
        title: "Booking Cancelled",
        body: `The booking at ${pitchName} was cancelled.`,
        resourceType: "booking",
        resourceId: payload.bookingId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "booking.expired": {
      const pitchName = payload.pitchName ?? "the venue";
      const challengerCap =
        payload.challengerCaptainId ??
        payload.organizerUserId ??
        (await resolveCaptainId(payload.challengerTeamId));
      const opponentCap =
        payload.opponentCaptainId ?? (await resolveCaptainId(payload.opponentTeamId));
      const recipients = [challengerCap, opponentCap].filter(Boolean) as string[];
      return recipients.map((recipientUserId) => ({
        recipientUserId,
        type: "BOOKING_EXPIRED",
        title: "Booking Request Expired",
        body: `The booking request at ${pitchName} expired.`,
        resourceType: "booking",
        resourceId: payload.bookingId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    // A Player in both Teams gets each of these once: both sides give them the same event key.
    case "match.scheduled": {
      const { matchId, startAt, pitchName, organizerUserId, sides, tournament } = payload as MatchScheduledPayload;
      if (new Date(startAt) <= now) return [];
      const stage = tournament ? `${tournament.name}, ${lowerFirst(tournament.stageName)}: ` : "";
      return (await withPlayersNow(organizerUserId, sides)).flatMap(({ playerIds, opponentTeamName }) =>
        playerIds.map((recipientUserId) => ({
          recipientUserId,
          type: "MATCH_SCHEDULED",
          title: "New match",
          body: `${stage}${opponentTeamName}, ${formatKickOff(startAt, now)} at ${pitchName}. Are you in?`,
          resourceType: "match",
          resourceId: matchId,
          eventKey: `${eventKey}:${recipientUserId}`,
        })),
      );
    }
    case "match.moved": {
      const { matchId, startAt, pitchName, reason, sides } = payload as MatchMovedPayload;
      if (new Date(startAt) <= now) return [];
      return sides.flatMap(({ opponentTeamName, userIds }) =>
        userIds.map((recipientUserId) => ({
          recipientUserId,
          type: "MATCH_MOVED",
          title: "Match moved",
          body: `${opponentTeamName} is now ${formatKickOff(startAt, now)} at ${pitchName}: “${reason}”`,
          resourceType: "match",
          resourceId: matchId,
          eventKey: `${eventKey}:${recipientUserId}`,
        })),
      );
    }
    case "match.cancelled": {
      const { matchId, startAt, pitchName, organizerUserId, cancelledByUserId, responsibleTeamId } =
        payload as MatchCancelledPayload;
      const sides = await withPlayersNow(
        organizerUserId,
        (payload as MatchCancelledPayload).sides,
        responsibleTeamId, // "Booking cancelled" goes to the other Team's Captain only
      );
      const isTold = (id: string, userIds: string[]) => userIds.includes(id) && id !== cancelledByUserId;
      return sides.flatMap(({ playerIds, userIds, opponentTeamName }) =>
        playerIds.filter((id) => isTold(id, userIds)).map((recipientUserId) => ({
          recipientUserId,
          type: "MATCH_CANCELLED",
          title: "Match cancelled",
          body: `${opponentTeamName}, ${formatKickOff(startAt, now)} at ${pitchName}, is cancelled.`,
          resourceType: "match",
          resourceId: matchId,
          eventKey: `${eventKey}:${recipientUserId}`,
        })),
      );
    }
    case "match.reply_reminder":
      return payload.recipients.map((recipient: { userId: string; opponentTeamName: string }) => ({
        recipientUserId: recipient.userId,
        type: "MATCH_REPLY_REMINDER",
        title: "Your Team needs your answer",
        body: `${recipient.opponentTeamName}, ${formatKickOff(payload.deadline, now)} at ${payload.pitchName}. Are you in?`,
        resourceType: "match",
        resourceId: payload.matchId,
        eventKey: `${eventKey}:${recipient.userId}`,
      }));
    case "match.replies": {
      const counts: MatchReplyCounts = payload.counts;
      return [
        {
          recipientUserId: payload.recipientUserId,
          type: "MATCH_REPLIES",
          title: "Who's coming",
          body: `${counts.in} in, ${counts.out} out, ${counts.noReply} no reply for ${algiersWeekday.format(new Date(payload.deadline))}`,
          resourceType: "match",
          resourceId: payload.matchId,
          eventKey: `${eventKey}:${payload.recipientUserId}`,
        },
      ];
    }
    case "match.reminder":
      return payload.recipientUserIds.map((recipientUserId: string) => ({
        recipientUserId,
        type: "MATCH_REMINDER",
        title: "Your match is soon",
        body: `Kick-off at ${algiersClock.format(new Date(payload.deadline))}, ${payload.pitchName}`,
        resourceType: "match",
        resourceId: payload.matchId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    case "match.player_out":
      return [
        {
          recipientUserId: payload.recipientUserId,
          type: "MATCH_PLAYER_OUT",
          title: "A Player is out",
          body: `${payload.playerName} is out. They were in your Lineup.`,
          resourceType: "match",
          resourceId: payload.matchId,
          eventKey: `${eventKey}:${payload.recipientUserId}`,
        },
      ];
    case "challenge.reminder":
      return [
        {
          recipientUserId: payload.recipientUserId,
          type: "CHALLENGE_REMINDER",
          title: "Answer a challenge",
          body: `${payload.challengerTeamName} challenged your Team. Answer by ${formatDeadline(payload.deadline)}.`,
          resourceType: "challenge",
          resourceId: payload.challengeId,
          eventKey: `${eventKey}:${payload.recipientUserId}`,
        },
      ];
    case "booking.reminder":
      return [
        {
          recipientUserId: payload.recipientUserId,
          type: "BOOKING_REMINDER",
          title: "Book a Pitch",
          body: `Your match against ${payload.opponentTeamName} has no Pitch yet. Request a Booking by ${formatDeadline(payload.deadline)}.`,
          resourceType: "challenge",
          resourceId: payload.challengeId,
          eventKey: `${eventKey}:${payload.recipientUserId}`,
        },
      ];
    case "booking.request_reminder":
      return [
        {
          recipientUserId: payload.recipientUserId,
          type: "BOOKING_REQUEST_REMINDER",
          title: "Answer a Booking request",
          body: `${payload.challengerTeamName} vs ${payload.opponentTeamName} at ${payload.pitchName}. Answer by ${formatDeadline(payload.deadline)}.`,
          resourceType: "booking",
          resourceId: payload.bookingId,
          eventKey: `${eventKey}:${payload.recipientUserId}`,
        },
      ];
    case "score.reminder":
      return [
        {
          recipientUserId: payload.recipientUserId,
          type: "SCORE_REMINDER",
          title: "Submit the score",
          body: `Submit the score of your match against ${payload.opponentTeamName} by ${formatDeadline(payload.deadline)}.`,
          resourceType: "match",
          resourceId: payload.matchId,
          eventKey: `${eventKey}:${payload.recipientUserId}`,
        },
      ];
    case "tournament.proposal_reminder":
    case "tournament.offer_reminder": {
      const toOffer = eventType === "tournament.proposal_reminder";
      const by = formatDeadline(payload.deadline);
      return [
        {
          recipientUserId: payload.recipientUserId,
          type: toOffer ? "TOURNAMENT_PROPOSAL_REMINDER" : "TOURNAMENT_OFFER_REMINDER",
          title: toOffer ? "Answer a tournament proposal" : "Answer the offer for your tournament",
          body: toOffer
            ? `${payload.tournamentName} waits for your answer. Make an offer or decline by ${by}.`
            : `${payload.tournamentName}: confirm by ${by}, or its times are gone.`,
          resourceType: "tournament_proposal",
          resourceId: payload.tournamentId,
          eventKey: `${eventKey}:${payload.recipientUserId}`,
        },
      ];
    }
    case "outcome.reported": {
      const challengerCap =
        payload.challengerCaptainId ?? (await resolveCaptainId(payload.challengerTeamId));
      const opponentCap =
        payload.opponentCaptainId ?? (await resolveCaptainId(payload.opponentTeamId));
      const teamCap = payload.teamId ? await resolveCaptainId(payload.teamId) : null;
      const recipients = Array.from(
        new Set([challengerCap, opponentCap, teamCap].filter(Boolean) as string[]),
      );
      return recipients.map((recipientUserId) => ({
        recipientUserId,
        type: "OUTCOME_REPORTED",
        title: "Match Outcome Reported",
        body: "The pitch owner reported the match outcome. Please review.",
        resourceType: "outcome",
        resourceId: payload.outcomeId ?? payload.bookingId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "outcome.accepted": {
      const recipientUserId = payload.pitchOwnerId;
      if (!recipientUserId) throw new Error("Missing pitchOwnerId in payload");
      return [
        {
          recipientUserId,
          type: "OUTCOME_ACCEPTED",
          title: "Outcome Accepted",
          body: "The reported match outcome was accepted and finalized.",
          resourceType: "outcome",
          resourceId: payload.outcomeId ?? payload.bookingId,
          eventKey: `${eventKey}:${recipientUserId}`,
        },
      ];
    }
    case "outcome.disputed": {
      const recipientUserId = payload.pitchOwnerId;
      if (!recipientUserId) throw new Error("Missing pitchOwnerId in payload");
      return [
        {
          recipientUserId,
          type: "OUTCOME_DISPUTED",
          title: "Outcome Disputed",
          body: "A team captain has disputed the reported match outcome.",
          resourceType: "outcome",
          resourceId: payload.outcomeId ?? payload.bookingId,
          eventKey: `${eventKey}:${recipientUserId}`,
        },
      ];
    }
    case "outcome.resolved": {
      const captain = payload.captainId ?? (await resolveCaptainId(payload.teamId));
      const recipients = [payload.pitchOwnerId, captain].filter(Boolean) as string[];
      return recipients.map((recipientUserId) => ({
        recipientUserId,
        type: "OUTCOME_RESOLVED",
        title: "Outcome Dispute Resolved",
        body: "The match outcome dispute has been resolved by an administrator.",
        resourceType: "outcome",
        resourceId: payload.outcomeId ?? payload.disputeId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "score.requested": {
      const { homeCaptainId, awayCaptainId } = await resolveMatchCaptains(payload);
      const recipients = [homeCaptainId, awayCaptainId].filter(Boolean) as string[];
      return recipients.map((recipientUserId) => ({
        recipientUserId,
        type: "SCORE_REQUESTED",
        title: "Submit Match Score",
        body: "Your match has ended. Please submit your final score.",
        resourceType: "match",
        resourceId: payload.matchId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "score.submitted": {
      const { homeCaptainId, awayCaptainId } = await resolveMatchCaptains(payload);
      const isHome = payload.submitterRole === "HOME" || payload.submitterRole === "HOME_CAPTAIN";
      const isAway = payload.submitterRole === "AWAY" || payload.submitterRole === "AWAY_CAPTAIN";
      const recipients = isHome
        ? [awayCaptainId]
        : isAway
          ? [homeCaptainId]
          : [homeCaptainId, awayCaptainId];
      const validRecipients = recipients.filter(Boolean) as string[];
      if (validRecipients.length === 0) throw new Error("Missing opposing captain ID in payload");
      // Never say the score: it stays hidden until the reader submits or the window closes.
      const submitter = isHome || isAway ? "Your opponent" : "The Pitch Owner";
      let submitYours = "";
      if ((isHome || isAway) && payload.submitBy && now < new Date(payload.submitBy)) {
        // Their own submission, if any, recorded its event too, perhaps after this one.
        const theirs = `score:submitted:${payload.matchId}:${isHome ? "AWAY" : "HOME"}_CAPTAIN`;
        if (!(await repo.findOutboxRecordByEventKey(theirs))) {
          submitYours = ` Submit yours by ${formatDeadline(payload.submitBy)}.`;
        }
      }
      return validRecipients.map((recipientUserId) => ({
        recipientUserId,
        type: "SCORE_SUBMITTED",
        title: "Score Submitted",
        body: `${submitter} submitted a score.${submitYours}`,
        resourceType: "match",
        resourceId: payload.matchId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "score.entered": {
      const { matchId, homeTeamName, awayTeamName, homeScore, awayScore, shootout, recipientUserIds, disputeBy } =
        payload as ScoreEnteredPayload;
      const penalties = shootout ? ` (${shootout.homeScore}–${shootout.awayScore} on penalties)` : "";
      const disputeIt = now < new Date(disputeBy) ? ` You can dispute it until ${formatDeadline(disputeBy)}.` : "";
      return recipientUserIds.map((recipientUserId) => ({
        recipientUserId,
        type: "SCORE_ENTERED",
        title: "The score is in",
        body: `${homeTeamName} ${homeScore}, ${awayTeamName} ${awayScore}${penalties}.${disputeIt}`,
        resourceType: "match",
        resourceId: matchId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "majority.pending": {
      const { homeCaptainId, awayCaptainId } = await resolveMatchCaptains(payload);
      const recipientUserId =
        payload.recipientCaptainId ??
        (payload.dissentingRole === "AWAY" || payload.dissentingRole === "AWAY_CAPTAIN"
          ? awayCaptainId
          : homeCaptainId);
      if (!recipientUserId) throw new Error("Missing recipientCaptainId in payload");
      return [
        {
          recipientUserId,
          type: "MAJORITY_PENDING",
          title: "Score Consensus Window Open",
          body: "A 24-hour majority consensus window has opened for your match score.",
          resourceType: "match",
          resourceId: payload.matchId,
          eventKey: `${eventKey}:${recipientUserId}`,
        },
      ];
    }
    case "result.disputed": {
      const { homeCaptainId, awayCaptainId } = await resolveMatchCaptains(payload);
      const recipients = [homeCaptainId, awayCaptainId].filter(Boolean) as string[];
      return recipients.map((recipientUserId) => ({
        recipientUserId,
        type: "RESULT_DISPUTED",
        title: "Match Result Disputed",
        body: "The match score result has been disputed and escalated to admin review.",
        resourceType: "match",
        resourceId: payload.matchId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "result.resolved": {
      const { homeCaptainId, awayCaptainId } = await resolveMatchCaptains(payload);
      const recipients = [homeCaptainId, awayCaptainId].filter(Boolean) as string[];
      const scoreStr =
        payload.homeScore !== undefined && payload.awayScore !== undefined
          ? `: ${payload.homeScore} - ${payload.awayScore}`
          : "";
      return recipients.map((recipientUserId) => ({
        recipientUserId,
        type: "RESULT_RESOLVED",
        title: "Result Dispute Resolved",
        body: `Admin has resolved the match result${scoreStr}.`,
        resourceType: "match",
        resourceId: payload.matchId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "elo.applied": {
      const { homeCaptainId, awayCaptainId } = await resolveMatchCaptains(payload);
      const results: CreateNotificationInput[] = [];
      if (homeCaptainId) {
        const delta = payload.homeRatingChange ?? 0;
        const sign = delta > 0 ? "+" : "";
        results.push({
          recipientUserId: homeCaptainId,
          type: "ELO_APPLIED",
          title: "Team Elo updated",
          body: `Match verified! Team Elo change: ${sign}${delta} points.`,
          resourceType: "match",
          resourceId: payload.matchId,
          eventKey: `${eventKey}:${homeCaptainId}`,
        });
      }
      if (awayCaptainId) {
        const delta = payload.awayRatingChange ?? 0;
        const sign = delta > 0 ? "+" : "";
        results.push({
          recipientUserId: awayCaptainId,
          type: "ELO_APPLIED",
          title: "Team Elo updated",
          body: `Match verified! Team Elo change: ${sign}${delta} points.`,
          resourceType: "match",
          resourceId: payload.matchId,
          eventKey: `${eventKey}:${awayCaptainId}`,
        });
      }
      return results;
    }
    case "player.promoted": {
      const { matchId, homeTeamName, awayTeamName, homeScore, awayScore, players } =
        payload as PlayerPromotedPayload;
      return players.map(({ userId, kind, division, elo, change }) => ({
        recipientUserId: userId,
        type: kind,
        title: `${kind === "PROMOTION" ? "Promoted to" : "You start in"} ${divisionName(division)}`,
        body:
          `${homeTeamName} ${homeScore}, ${awayTeamName} ${awayScore}. ` +
          `Your Elo is ${elo}${change === undefined ? "" : `, up ${change}`}.`,
        resourceType: "match",
        resourceId: matchId,
        eventKey: `${eventKey}:${userId}`,
      }));
    }
    case "team.invited":
      return [
        {
          recipientUserId: payload.inviteeId,
          type: "TEAM_INVITATION",
          title: "Join a Team",
          body: `${payload.teamName} invited you`,
          resourceType: "invitation",
          resourceId: payload.invitationId,
          eventKey: `${eventKey}:${payload.inviteeId}`,
        },
      ];
    case "team.player_joined": {
      const recipients = await resolveOneCaptain("teamId", null, payload.teamId);
      return recipients.map((recipientUserId) => ({
        recipientUserId,
        type: "TEAM_PLAYER_JOINED",
        title: "New Player",
        body: `${payload.playerName} joined ${payload.teamName}`,
        resourceType: "team",
        resourceId: payload.teamId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "tournament.opened": {
      const { tournamentId } = payload as TournamentOpenedPayload;
      const opening = await tournamentsService.getOpening(tournamentId, now);
      if (!opening) return [];
      const { hostId, name, city, format, startAt, closesAt } = opening;
      const captains = await teamsService.getCaptainsByFormat(city, format);
      return captains.filter((captainId) => captainId !== hostId).map((recipientUserId) => ({
        recipientUserId,
        type: "TOURNAMENT_OPENED",
        title: "New tournament",
        body: `${name} starts ${formatKickOff(startAt, now)}. Ask to enter by ${formatKickOff(closesAt, now)}.`,
        resourceType: "tournament",
        resourceId: tournamentId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "tournament.proposed":
    case "tournament.offered":
    case "tournament.proposal_declined":
    case "tournament.proposal_expired":
    case "tournament.offer_confirmed":
    case "tournament.offer_refused":
    case "tournament.offer_expired":
    case "tournament.entry_asked":
    case "tournament.entries_closed":
    case "tournament.host_left":
    case "tournament.host_changed": {
      const { tournamentId, recipientUserId } = payload as PlayerTournamentPayload;
      return [
        {
          recipientUserId,
          ...playerTournamentMessage(payload as PlayerTournamentPayload),
          resourceType: ABOUT_A_PROPOSAL.includes(eventType) ? "tournament_proposal" : "tournament",
          resourceId: tournamentId,
          eventKey: `${eventKey}:${recipientUserId}`,
        },
      ];
    }
    case "tournament.entry_accepted":
    case "tournament.entry_declined":
    case "tournament.entry_reopened":
    case "tournament.entry_removed": {
      const { tournamentId, tournamentName, teamId, reason, recipientUserIds } = payload as TournamentEntryPayload;
      const team = await teamsService.getTeam(teamId);
      const message = {
        "tournament.entry_accepted": {
          type: "TOURNAMENT_ENTRY_ACCEPTED",
          title: "Your Team is in",
          body: `${team.name} has a place in ${tournamentName}.`,
        },
        "tournament.entry_declined": {
          type: "TOURNAMENT_ENTRY_DECLINED",
          title: "Your Team isn't in",
          body: `${team.name} didn't get a place in ${tournamentName}.`,
        },
        "tournament.entry_reopened": {
          type: "TOURNAMENT_ENTRY_REOPENED",
          title: "Your request is open again",
          body: `The Host moved the closing date of ${tournamentName}, so ${team.name} waits for an answer again.`,
        },
        "tournament.entry_removed": {
          type: "TOURNAMENT_ENTRY_REMOVED",
          title: "Your Team was removed",
          body: `${team.name} was removed from ${tournamentName}${reasonGiven(reason)}`,
        },
      }[eventType];
      return recipientUserIds.map((recipientUserId) => ({
        recipientUserId,
        ...message,
        resourceType: "tournament",
        resourceId: tournamentId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "tournament.cancelled": {
      const { tournamentId, tournamentName, reason, recipientUserIds } = payload as TournamentCancelledPayload;
      return recipientUserIds.map((recipientUserId) => ({
        recipientUserId,
        type: "TOURNAMENT_CANCELLED",
        title: "Tournament cancelled",
        body: `${tournamentName} is cancelled${reasonGiven(reason)}`,
        resourceType: "tournament",
        resourceId: tournamentId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    case "tournament.drawn": {
      const { tournamentId, tournamentName, teams } = payload as TournamentDrawnPayload;
      const players = await teamsService.getTeamPlayers(teams.map(({ teamId }) => teamId));
      // One message each, also for a Player in two of the Teams.
      const groupsOf = new Map<string, string[]>();
      for (const { teamId, stageName, matches } of teams) {
        const list = matches.map((match) => `${match.opponentTeamName}, ${formatKickOff(match.startAt, now)}`).join("; ");
        for (const { userId } of players.get(teamId) ?? []) {
          groupsOf.set(userId, [...(groupsOf.get(userId) ?? []), `${stageName}: ${list}.`]);
        }
      }
      return [...groupsOf].map(([recipientUserId, groups]) => ({
        recipientUserId,
        type: "TOURNAMENT_DRAWN",
        title: "The draw is made",
        body: `${tournamentName}. ${groups.join(" ")}`,
        resourceType: "tournament",
        resourceId: tournamentId,
        eventKey: `${eventKey}:${recipientUserId}`,
      }));
    }
    default:
      throw new Error(`Unhandled event type: ${eventType}`);
  }
}

/** Several events of one kind at once, for a transition that touches many matches. */
export function recordOutboxEvents(
  eventType: string,
  events: { eventKey: string; payload: object }[],
  tx: RepositoryContext,
): Promise<void> {
  return repo.createOutboxRecords(events.map((event) => ({ ...event, eventType })), tx);
}

/**
 * Inserts an outbox row into PostgreSQL within the given domain transaction.
 * If the domain transaction rolls back, this record is discarded automatically.
 */
export async function recordOutboxEvent(
  eventKeyOrInput:
    | string
    | {
        eventKey: string;
        eventType: string;
        payload: unknown;
        occurredAt?: Date;
      },
  eventTypeOrTx?: string | RepositoryContext,
  payload?: unknown,
  tx?: RepositoryContext,
): Promise<void> {
  if (typeof eventKeyOrInput === "object" && eventKeyOrInput !== null) {
    const input = eventKeyOrInput;
    const contextTx = eventTypeOrTx as RepositoryContext | undefined;
    await repo.createOutboxRecord(
      {
        eventKey: input.eventKey,
        eventType: input.eventType,
        payload: input.payload as any,
        occurredAt: input.occurredAt,
      },
      contextTx,
    );
  } else {
    await repo.createOutboxRecord(
      {
        eventKey: eventKeyOrInput,
        eventType: eventTypeOrTx as string,
        payload: payload as any,
      },
      tx,
    );
  }
}

/**
 * Sends a reminder in the transaction that found its action still due, once per event key. It
 * doesn't wait in the outbox, where the action could be done, or its deadline pass, before it is
 * sent. Lock what the action changes first. False if this reminder was already sent.
 */
export async function sendReminder(
  eventKey: string,
  { eventType, ...payload }: ReminderEvent,
  now: Date,
  tx: RepositoryContext,
): Promise<boolean> {
  const isNew = await repo.createProcessedOutboxRecord(
    { eventKey, eventType, payload, processedAt: now },
    tx,
  );
  if (!isNew) return false;
  // Like the reminder itself, its push is never sent after the deadline.
  const deadline = new Date(payload.deadline);
  const expiry = pushService.pushExpiry(now);
  const pushUntil = deadline < expiry ? deadline : expiry;
  for (const notification of await resolveEventNotifications(eventType, payload, eventKey, now)) {
    await createNotification(notification, tx, pushUntil);
  }
  return true;
}

/**
 * Takes back events that haven't been sent, so they never are. Waits for one that is being sent.
 */
export async function withdrawOutboxEvents(
  eventKeys: string[],
  now: Date,
  tx: RepositoryContext,
): Promise<void> {
  await repo.markOutboxRecordsProcessed(eventKeys, now, tx);
}

/** The events recorded so far, sent or not, whose keys start with one of these. */
export const getEventKeys = (eventKeyPrefixes: string[], tx: RepositoryContext) =>
  repo.findEventKeys(eventKeyPrefixes, tx);

/** For each of these, whether one of its events was sent to its user, or waits to be, in the same order. */
export async function wereNotified(
  asked: { userId: string; eventKeys: string[] }[],
  tx: RepositoryContext,
): Promise<boolean[]> {
  const keys = asked.map(({ userId, eventKeys }) => eventKeys.map((eventKey) => `${eventKey}:${userId}`));
  const userIds = [...new Set(asked.map(({ userId }) => userId))];
  const sent = new Set(await repo.findSentEventKeys(userIds, keys.flat(), tx));
  const eventKeys = [...new Set(asked.flatMap((one) => one.eventKeys))];
  const waiting = new Set(await repo.findWaitingEventKeys(eventKeys, tx));
  return asked.map((one, i) => keys[i]!.some((key) => sent.has(key)) || one.eventKeys.some((key) => waiting.has(key)));
}

/**
 * Processes unprocessed outbox rows and delivers notifications to recipients. One transaction per
 * row writes every recipient's notification and its pushes, and marks the row processed.
 * Failed attempts increment count and set bounded exponential backoff.
 */
export async function processOutbox(
  batchSize: number = 50,
  now: Date = new Date(),
): Promise<{ processedCount: number; failedCount: number }> {
  const records = await repo.findUnprocessedOutboxRecords(now, batchSize);
  let processedCount = 0;
  let failedCount = 0;

  for (const record of records) {
    try {
      const notifications = await resolveEventNotifications(
        record.eventType,
        record.payload,
        record.eventKey,
        now,
      );

      // Counted from when it happened: the worker may have been down since.
      const pushUntil = pushService.pushExpiry(record.occurredAt);
      await withTransaction(async (tx) => {
        // The accounts first, like a deletion, which can withdraw this same event.
        const deleted = await usersService.getDeletedUserIds(
          notifications.map((notif) => notif.recipientUserId),
          tx,
        );
        // Before anything is sent: the event may have been withdrawn meanwhile, or changed, and then the next pass sends it.
        if (!(await repo.claimOutboxRecord(record, now, tx))) return;
        // Deliver notification to each recipient whose account still exists
        for (const notif of notifications) {
          if (deleted.has(notif.recipientUserId)) continue;
          await createNotification(notif, tx, pushUntil);
        }
      });
      processedCount++;
    } catch (err: any) {
      const attempt = record.attemptCount + 1;
      const nextAttempt = new Date(now.getTime() + computeBackoffMs(attempt));
      await repo.markOutboxRecordFailed(
        record.eventKey,
        attempt,
        err?.message ?? String(err),
        nextAttempt,
      );
      failedCount++;
    }
  }

  return { processedCount, failedCount };
}
