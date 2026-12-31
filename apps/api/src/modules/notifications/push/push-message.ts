import { PUSH_QUIET_CHANNEL_ID, type PushData, type PushGroup } from "@footconnect/shared";
import type { PushMessage } from "./expo-push";

/** The switch each notification belongs to. A type that isn't here is never pushed. */
const GROUP_OF_TYPE: Readonly<Record<string, PushGroup>> = {
  CHALLENGE_RECEIVED: "challengesAndBookings",
  CHALLENGE_ACCEPTED: "challengesAndBookings",
  CHALLENGE_DECLINED: "challengesAndBookings",
  CHALLENGE_CANCELLED: "challengesAndBookings",
  CHALLENGE_EXPIRED: "challengesAndBookings",
  CHALLENGE_REMINDER: "challengesAndBookings",
  BOOKING_CONFIRMED: "challengesAndBookings",
  BOOKING_DECLINED: "challengesAndBookings",
  BOOKING_CANCELLED: "challengesAndBookings",
  BOOKING_EXPIRED: "challengesAndBookings",
  BOOKING_REMINDER: "challengesAndBookings",
  TOURNAMENT_OPENED: "challengesAndBookings",
  TOURNAMENT_ENTRY_ACCEPTED: "challengesAndBookings",
  TOURNAMENT_ENTRY_DECLINED: "challengesAndBookings",
  TOURNAMENT_ENTRY_REOPENED: "challengesAndBookings",
  TOURNAMENT_ENTRY_REMOVED: "challengesAndBookings",
  TOURNAMENT_CANCELLED: "challengesAndBookings",
  TOURNAMENT_OFFERED: "challengesAndBookings",
  TOURNAMENT_OFFER_REMINDER: "challengesAndBookings",
  TOURNAMENT_PROPOSAL_DECLINED: "challengesAndBookings",
  TOURNAMENT_PROPOSAL_EXPIRED: "challengesAndBookings",
  TOURNAMENT_ENTRY_ASKED: "challengesAndBookings",
  TOURNAMENT_ENTRIES_CLOSED: "challengesAndBookings",
  TOURNAMENT_HOST_CHANGED: "challengesAndBookings",

  MATCH_SCHEDULED: "matchDay",
  MATCH_REPLY_REMINDER: "matchDay",
  MATCH_REPLIES: "matchDay",
  MATCH_REMINDER: "matchDay",
  MATCH_PLAYER_OUT: "matchDay",
  MATCH_MOVED: "matchDay",
  MATCH_CANCELLED: "matchDay",
  SCORE_REQUESTED: "matchDay",
  SCORE_REMINDER: "matchDay",
  SCORE_ENTERED: "matchDay",
  MAJORITY_PENDING: "matchDay",
  RESULT_DISPUTED: "matchDay",
  OUTCOME_REPORTED: "matchDay",
  TOURNAMENT_DRAWN: "matchDay",

  ELO_APPLIED: "results",
  PROMOTION: "results",
  FIRST_DIVISION: "results",
  RESULT_RESOLVED: "results",
  OUTCOME_RESOLVED: "results",

  TEAM_INVITATION: "teams",
  TEAM_PLAYER_JOINED: "teams",
};

export function pushGroupOf(type: string): PushGroup | null {
  return GROUP_OF_TYPE[type] ?? null;
}

const algiersHour = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Algiers",
  hour: "2-digit",
  hourCycle: "h23",
});

/** From 23:00 to 08:00 in Algiers, pushes arrive without sound. */
export function isQuietTime(now: Date): boolean {
  const hour = Number(algiersHour.format(now));
  return hour >= 23 || hour < 8;
}

export interface PushableNotification {
  id: string;
  recipientUserId: string;
  type: string;
  title: string;
  body: string;
  resourceType: string | null;
  resourceId: string | null;
}

export function toPushMessage(
  notification: PushableNotification,
  { token, expiresAt, unreadCount, now }: { token: string; expiresAt: Date; unreadCount: number; now: Date },
): PushMessage {
  const { id, recipientUserId, type, title, body, resourceType, resourceId } = notification;
  const data: PushData = { notificationId: id, recipientUserId, type, resourceType, resourceId };
  return {
    to: token,
    title,
    body,
    data,
    badge: unreadCount,
    // A push sent twice, after a crash, replaces itself: `tag` does it for one already shown on Android.
    collapseId: id,
    tag: id,
    priority: "high",
    expiration: Math.floor(expiresAt.getTime() / 1000),
    // The sound is the message's on iPhone, and the channel's on Android.
    ...(isQuietTime(now) ? { channelId: PUSH_QUIET_CHANNEL_ID } : { sound: "default" }),
  };
}
