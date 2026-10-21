import type { MatchDetail, MatchStatus, MatchSummary } from "@footconnect/shared";

/**
 * Returns formatted multi-line shareable text for calendar/messaging export.
 * Clean, descriptive, and containing all essential match logistics without needing in-app chat.
 */
export function formatMatchShareText(match: MatchDetail | MatchSummary): string {
  const address = match.pitch.address
    ? `${match.pitch.address}, ${match.pitch.city}`
    : match.pitch.city;

  const formatName = match.format.replace(/_/g, " ");
  const fee = `${(match.priceAmountMinor / 100).toLocaleString()} ${match.currency}`;
  const paymentState = match.paymentStatus.replace(/_/g, " ");

  const lines = [
    `⚽ FOOTCONNECT FIXTURE`,
    `🏆 ${match.homeTeam.name} vs ${match.awayTeam.name}`,
    `📅 Date: ${match.algiersDateLabel}`,
    `⏰ Kickoff: ${match.algiersTimeRangeLabel} (Africa/Algiers, UTC+1)`,
    `🏟 Venue: ${match.pitch.name}`,
    `📍 Address: ${address}`,
    `📐 Format: ${formatName}`,
    `💰 Pitch Fee: ${fee} (${paymentState})`,
    `⚡ Match Status: ${match.status.replace(/_/g, " ")}`,
  ];

  return lines.join("\n");
}

/**
 * Formats full venue address for copying or mapping.
 */
export function getPitchFullAddress(pitch: {
  name: string;
  address?: string | null;
  city: string;
}): string {
  const parts = [pitch.name, pitch.address, pitch.city].filter(Boolean);
  return parts.join(", ");
}

/**
 * Maps match status to human-readable label and UI tone.
 */
export function getMatchStatusMeta(status: MatchStatus): {
  label: string;
  tone: "win" | "loss" | "draw" | "neutral";
  isCancelled: boolean;
  isNoShow: boolean;
} {
  switch (status) {
    case "SCHEDULED":
      return { label: "CONFIRMED FIXTURE", tone: "win", isCancelled: false, isNoShow: false };
    case "CANCELLED":
      return { label: "CANCELLED", tone: "loss", isCancelled: true, isNoShow: false };
    case "NO_SHOW":
      return { label: "NO SHOW", tone: "draw", isCancelled: false, isNoShow: true };
    case "AWAITING_RESULTS":
      return { label: "AWAITING RESULTS", tone: "draw", isCancelled: false, isNoShow: false };
    case "CONSENSUS_PENDING":
      return { label: "CONSENSUS PENDING", tone: "draw", isCancelled: false, isNoShow: false };
    case "VERIFIED":
      return { label: "VERIFIED", tone: "win", isCancelled: false, isNoShow: false };
    case "DISPUTED":
      return { label: "DISPUTED", tone: "loss", isCancelled: false, isNoShow: false };
    default:
      return { label: status, tone: "neutral", isCancelled: false, isNoShow: false };
  }
}
