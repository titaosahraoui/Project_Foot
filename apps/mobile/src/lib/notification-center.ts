import type { NotificationDto } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { IconName } from "../components/legacy";
import { formatAlgiersDateTime } from "./algiers-time";

export interface NotificationMeta {
  icon: IconName;
  badgeLabel: string;
  badgeColor: string;
  badgeBg: string;
}

export interface NotificationDeepLink {
  tab: "Play" | "Teams";
  screen: string;
  params?: Record<string, unknown>;
  requiresPreflight: boolean;
}

/**
 * Returns icon, tag label, and color styling for a given notification type.
 */
export function getNotificationMeta(type: string): NotificationMeta {
  if (type.startsWith("CHALLENGE_")) {
    return {
      icon: "trophy",
      badgeLabel: "CHALLENGE",
      badgeColor: colors.primaryContainer,
      badgeBg: "rgba(195, 244, 0, 0.12)",
    };
  }
  if (type.startsWith("BOOKING_")) {
    return {
      icon: "calendar",
      badgeLabel: "BOOKING",
      badgeColor: colors.info,
      badgeBg: "rgba(52, 183, 255, 0.12)",
    };
  }
  if (type.startsWith("OUTCOME_")) {
    return {
      icon: "shield-check",
      badgeLabel: "OUTCOME",
      badgeColor: colors.win,
      badgeBg: colors.winBg,
    };
  }
  if (type === "SCORE_SUBMITTED" || type === "SCORE_REQUESTED") {
    return {
      icon: "award",
      badgeLabel: "SCORE",
      badgeColor: colors.warning,
      badgeBg: colors.drawBg,
    };
  }
  if (type === "MAJORITY_PENDING") {
    return {
      icon: "clock",
      badgeLabel: "CONSENSUS",
      badgeColor: colors.warning,
      badgeBg: colors.drawBg,
    };
  }
  if (type === "RESULT_DISPUTED") {
    return {
      icon: "shield-alert",
      badgeLabel: "DISPUTED",
      badgeColor: colors.loss,
      badgeBg: colors.lossBg,
    };
  }
  if (type === "RESULT_RESOLVED") {
    return {
      icon: "check",
      badgeLabel: "RESOLVED",
      badgeColor: colors.win,
      badgeBg: colors.winBg,
    };
  }
  if (type === "ELO_APPLIED") {
    return {
      icon: "trending-up",
      badgeLabel: "ELO RATING",
      badgeColor: colors.primaryContainer,
      badgeBg: "rgba(195, 244, 0, 0.12)",
    };
  }
  if (type === "MATCH_REMINDER") {
    return {
      icon: "bell",
      badgeLabel: "REMINDER",
      badgeColor: colors.warning,
      badgeBg: colors.drawBg,
    };
  }
  return {
    icon: "bell",
    badgeLabel: "NOTIFICATION",
    badgeColor: colors.primaryContainer,
    badgeBg: "rgba(195, 244, 0, 0.12)",
  };
}

/**
 * Formats relative time from a timestamp.
 */
export function formatRelativeTime(
  dateInput: string | Date,
  now: Date = new Date(),
): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (isNaN(diffSec) || diffSec < 0) return "Just now";
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  try {
    return formatAlgiersDateTime(date.toISOString());
  } catch {
    return date.toLocaleDateString();
  }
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
        tab: "Teams",
        screen: "Leaderboard",
        requiresPreflight: false,
      };
    }
    return null;
  }

  switch (resourceType) {
    case "challenge":
      return {
        tab: "Play",
        screen: "ChallengeDetail",
        params: { challengeId: resourceId },
        requiresPreflight: true,
      };
    case "match":
      return {
        tab: "Play",
        screen: "MatchDetail",
        params: { matchId: resourceId },
        requiresPreflight: true,
      };
    case "booking":
      return {
        tab: "Play",
        screen: "UpcomingMatches",
        requiresPreflight: true,
      };
    case "outcome":
      return {
        tab: "Play",
        screen: "OutcomeReview",
        params: { outcomeId: resourceId },
        requiresPreflight: false,
      };
    case "team":
      return {
        tab: "Teams",
        screen: "TeamDetail",
        params: { teamId: resourceId },
        requiresPreflight: true,
      };
    default:
      return {
        tab: "Play",
        screen: "PlayHome",
        requiresPreflight: false,
      };
  }
}
