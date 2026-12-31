import type { NotificationDto } from "@footconnect/shared";
import type { SharedPage } from "./shared-pages";
import { formatDay } from "./time-words";

/** A lucide icon per kind of notification. The screen maps each name to its component. */
export type NotificationIconName =
  | "swords"
  | "calendar"
  | "calendar-clock"
  | "shield-check"
  | "trending-up"
  | "medal"
  | "users"
  | "trophy"
  | "bell";

/**
 * The kind of a notification: it picks the icon tile's colour (never lime) and the word read with
 * it, so the colour is never the only cue.
 */
export type NotificationKind = "challenge" | "booking" | "match" | "outcome" | "elo" | "division" | "team" | "tournament" | "other";

export interface NotificationMeta {
  kind: NotificationKind;
  icon: NotificationIconName;
  /** The kind in words, read before the title. */
  word: string;
}

/**
 * Where a notification leads. It names a screen and never a tab: the page opens in the stack of
 * the tab you're in, and every tab's stack holds these screens (`SHARED_PAGES`).
 */
export interface NotificationDeepLink {
  screen: SharedPage;
  params?: Record<string, unknown>;
  requiresPreflight: boolean;
}

const MATCH_KINDS = ["MATCH_", "SCORE_", "RESULT_", "MAJORITY_"];

/** The kind, icon and word for a type of notification. Types the app doesn't know yet get the plain bell. */
export function getNotificationMeta(type: string): NotificationMeta {
  if (type.startsWith("CHALLENGE_")) return { kind: "challenge", icon: "swords", word: "Challenge" };
  if (type.startsWith("BOOKING_")) return { kind: "booking", icon: "calendar", word: "Booking" };
  if (MATCH_KINDS.some((prefix) => type.startsWith(prefix))) return { kind: "match", icon: "calendar-clock", word: "Match" };
  if (type.startsWith("OUTCOME_")) return { kind: "outcome", icon: "shield-check", word: "Booking outcome" };
  if (type.startsWith("ELO_") || type.includes("RATING")) return { kind: "elo", icon: "trending-up", word: "Elo" };
  if (type === "PROMOTION" || type === "FIRST_DIVISION") return { kind: "division", icon: "medal", word: "Division" };
  if (type.startsWith("TEAM_")) return { kind: "team", icon: "users", word: "Team" };
  if (type.startsWith("TOURNAMENT_")) return { kind: "tournament", icon: "trophy", word: "Tournament" };
  return { kind: "other", icon: "bell", word: "Notification" };
}

/** The Inbox's scoreboard: "Unread 2 of 3" out of all your notifications (the server's total), or all caught up. */
export function inboxScore(
  unread: number,
  total: number,
): { unread: number; total: number; caughtUp: boolean; label: string } {
  const caughtUp = unread === 0;
  const label = `Unread, ${unread} of ${total}${caughtUp ? ". You're all caught up" : ""}`;
  return { unread, total, caughtUp, label };
}

/**
 * Whether opening a notification failed because its page is gone (the API answered 404), so the
 * card can say "This is no longer available." A network or server failure is not that.
 */
export function isGone(error: unknown): boolean {
  return typeof error === "object" && error !== null && "status" in error && (error as { status: unknown }).status === 404;
}

export type DayGroupTitle = "Today" | "Yesterday" | "Earlier";

/**
 * Notifications grouped by Algiers day: Today, Yesterday and Earlier, in that order, each
 * keeping the list's order. Empty groups are left out.
 */
export function groupByDay<T extends { createdAt: string | Date }>(
  items: readonly T[],
  now: Date,
): { title: DayGroupTitle; items: T[] }[] {
  const groups: Record<DayGroupTitle, T[]> = { Today: [], Yesterday: [], Earlier: [] };
  for (const item of items) {
    const day = formatDay(new Date(item.createdAt).toISOString(), now);
    groups[day === "Today" || day === "Yesterday" ? day : "Earlier"].push(item);
  }
  return (["Today", "Yesterday", "Earlier"] as const)
    .filter((title) => groups[title].length > 0)
    .map((title) => ({ title, items: groups[title] }));
}

/**
 * Resolves the destination deep link parameters from a notification.
 */
export function resolveNotificationDeepLink(
  notification: Pick<NotificationDto, "type" | "resourceType" | "resourceId">,
): NotificationDeepLink | null {
  const { resourceType, resourceId, type } = notification;

  // General rating / Elo movements without specific resource link to Leaderboard
  if (!resourceType || !resourceId) {
    if (type.includes("ELO") || type.includes("RATING") || type.includes("LEADERBOARD")) {
      return {
        screen: "Leaderboard",
        requiresPreflight: false,
      };
    }
    return null;
  }

  switch (resourceType) {
    case "challenge":
      return {
        screen: "ChallengeDetail",
        params: { challengeId: resourceId },
        requiresPreflight: true,
      };
    case "match":
      return {
        screen: "MatchDetail",
        params: { matchId: resourceId },
        requiresPreflight: true,
      };
    case "booking":
      return {
        screen: "UpcomingMatches",
        requiresPreflight: true,
      };
    case "outcome":
      return {
        screen: "OutcomeReview",
        params: { outcomeId: resourceId },
        requiresPreflight: false,
      };
    case "team":
      return {
        screen: "TeamDetail",
        params: { teamId: resourceId },
        requiresPreflight: true,
      };
    case "tournament":
      return {
        screen: "Tournament",
        params: { tournamentId: resourceId },
        requiresPreflight: true,
      };
    case "tournament_proposal":
      return {
        screen: "TournamentProposal",
        params: { proposalId: resourceId },
        requiresPreflight: true,
      };
    case "invitation":
      return {
        screen: "Invitations",
        requiresPreflight: false,
      };
    default:
      // A kind of resource the app doesn't know has no page to open.
      return null;
  }
}
