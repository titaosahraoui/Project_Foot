import { CITIES, type City } from "@footconnect/shared";

/**
 * Competition UI Utilities for Elo, Standings, and Verification (Milestone 12 - T05)
 *
 * Formats rating movements (e.g. 1292 → +24 → 1316), city rank resolution,
 * verification methods, and NEW reliability states.
 */

export interface FormattedRatingMovement {
  before: number;
  delta: number;
  after: number;
  formattedDelta: string;
  movementText: string;
  isPositive: boolean;
  isNegative: boolean;
  isZero: boolean;
  tone: "win" | "loss" | "draw";
}

/**
 * Formats rating movement into standard representation: `1292 → +24 → 1316`.
 */
export function formatRatingMovement(
  ratingBefore: number,
  ratingChange: number,
  ratingAfter?: number,
): FormattedRatingMovement {
  const delta = Math.round(ratingChange);
  const before = Math.round(ratingBefore);
  const after = ratingAfter !== undefined ? Math.round(ratingAfter) : before + delta;

  const formattedDelta = delta > 0 ? `+${delta}` : `${delta}`;
  const movementText = `${before} → ${formattedDelta} → ${after}`;

  const isPositive = delta > 0;
  const isNegative = delta < 0;
  const isZero = delta === 0;
  const tone: "win" | "loss" | "draw" = isPositive ? "win" : isNegative ? "loss" : "draw";

  return {
    before,
    delta,
    after,
    formattedDelta,
    movementText,
    isPositive,
    isNegative,
    isZero,
    tone,
  };
}

/**
 * Formats result verification method into user-friendly uppercase label.
 */
export function formatVerificationMethod(method?: string | null): string {
  if (!method) return "VERIFIED";
  switch (method.toUpperCase()) {
    case "UNANIMOUS":
      return "UNANIMOUS CONSENSUS";
    case "MAJORITY":
      return "MAJORITY (2/3)";
    case "CAPTAINS_AGREED":
      return "CAPTAINS AGREED";
    case "ADMIN_RESOLVED":
      return "ADMIN ADJUDICATED";
    default:
      return method.replace(/_/g, " ").toUpperCase();
  }
}

export interface ReliabilityBadgeInfo {
  isNew: boolean;
  label: string;
  badgeText: string;
  description: string;
  tone: "neutral" | "brand" | "win" | "loss" | "draw";
}

/**
 * Evaluates whether a team has established reliability or is in the NEW state.
 * Teams with null percentage, label === "NEW", or 0 resolved matches display NEW.
 */
export function getReliabilityBadgeInfo(
  reliability?: {
    percentage?: number | null;
    completed?: number;
    lateCancellations?: number;
    noShows?: number;
    label?: string;
  } | null,
): ReliabilityBadgeInfo {
  if (
    !reliability ||
    reliability.percentage === null ||
    reliability.percentage === undefined ||
    reliability.label === "NEW" ||
    ((reliability.completed ?? 0) === 0 &&
      (reliability.lateCancellations ?? 0) === 0 &&
      (reliability.noShows ?? 0) === 0)
  ) {
    return {
      isNew: true,
      label: "NEW",
      badgeText: "NEW RELIABILITY",
      description: "100% baseline trust (New team)",
      tone: "neutral",
    };
  }

  const pct = Math.round(reliability.percentage);
  const completed = reliability.completed ?? 0;
  const late = reliability.lateCancellations ?? 0;
  const noShows = reliability.noShows ?? 0;

  return {
    isNew: false,
    label: `${pct}%`,
    badgeText: `${pct}% RELIABLE`,
    description: `${completed} completed · ${late} late · ${noShows} no-show`,
    tone: pct >= 80 ? "win" : "loss",
  };
}

export interface CityRankDisplay {
  rank: number | null;
  isRanked: boolean;
  displayText: string;
  subtext: string;
}

/**
 * Resolves a team's rank from its city's leaderboard entries.
 */
export function getCityRankDisplay(
  teamId: string | null | undefined,
  leaderboardItems: Array<{ rank: number; team: { id: string } }> | null | undefined,
  city: City,
): CityRankDisplay {
  const { name } = CITIES[city];
  if (!teamId || !leaderboardItems || leaderboardItems.length === 0) {
    return {
      rank: null,
      isRanked: false,
      displayText: "UNRANKED",
      subtext: `Play 1 match to enter ${name} standings`,
    };
  }

  const found = leaderboardItems.find((item) => item.team.id === teamId);
  if (!found) {
    return {
      rank: null,
      isRanked: false,
      displayText: "UNRANKED",
      subtext: `Play 1 match to enter ${name} standings`,
    };
  }

  return {
    rank: found.rank,
    isRanked: true,
    displayText: `#${found.rank} ${name.toUpperCase()}`,
    subtext: `Ranked #${found.rank} in ${name}`,
  };
}
