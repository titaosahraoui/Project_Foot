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
  | "users"
  | "bell";

export interface NotificationMeta {
  icon: NotificationIconName;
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

/** The icon for a kind of notification. Kinds the app doesn't know yet get the bell. */
export function getNotificationMeta(type: string): NotificationMeta {
  if (type.startsWith("CHALLENGE_")) return { icon: "swords" };
  if (type.startsWith("BOOKING_")) return { icon: "calendar" };
  if (MATCH_KINDS.some((prefix) => type.startsWith(prefix))) return { icon: "calendar-clock" };
  if (type.startsWith("OUTCOME_")) return { icon: "shield-check" };
  if (type.startsWith("ELO_") || type.includes("RATING")) return { icon: "trending-up" };
  if (type.startsWith("TEAM_")) return { icon: "users" };
  return { icon: "bell" };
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
  notification: NotificationDto,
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
    default:
      // A kind of resource the app doesn't know has no page to open.
      return null;
  }
}
