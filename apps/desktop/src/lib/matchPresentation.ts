import { formatDzd } from "./formatMoney";

interface ShareableMatch {
  homeTeam: { name: string };
  awayTeam: { name: string };
  algiersDateLabel: string;
  algiersTimeRangeLabel: string;
  pitch: { name: string; city: string; address?: string | null };
  format: string;
  priceAmountMinor: number;
  paymentStatus: string;
  status: string;
}

/** An enum value as words: `FIVE_A_SIDE` is "FIVE A SIDE". */
export function enumLabel(value: string): string {
  return value.replace(/_/g, " ");
}

/** The nine-line fixture summary Share Fixture puts on the clipboard. */
export function buildShareSummary(match: ShareableMatch): string {
  return [
    "⚽ FOOTCONNECT FIXTURE",
    `🏆 ${match.homeTeam.name} vs ${match.awayTeam.name}`,
    `📅 Date: ${match.algiersDateLabel}`,
    `⏰ Kickoff: ${match.algiersTimeRangeLabel} (Africa/Algiers, UTC+1)`,
    `🏟 Pitch: ${match.pitch.name} (${match.pitch.city})`,
    `📍 Address: ${match.pitch.address || match.pitch.city}`,
    `📐 Format: ${enumLabel(match.format)}`,
    `💰 Pitch Fee: ${formatDzd(match.priceAmountMinor)} (${match.paymentStatus})`,
    `⚡ Status: ${enumLabel(match.status)}`,
  ].join("\n");
}

export const MATCH_RESULT_POLL_MS = 10_000;

/**
 * Whether the result status keeps refreshing: while consensus is pending, the majority window is
 * open, or there is no result yet and the match is neither disputed nor cancelled.
 */
export function matchResultPollInterval(
  state: { status: string; result?: unknown; consensusWindow?: { status?: string } | null } | undefined,
): number | false {
  if (!state) return false;
  const waiting =
    state.status === "CONSENSUS_PENDING" ||
    state.consensusWindow?.status === "OPEN" ||
    (!state.result && state.status !== "DISPUTED" && state.status !== "CANCELLED");
  return waiting ? MATCH_RESULT_POLL_MS : false;
}

/** A 403, or an error message that says forbidden or permission. */
export function isForbiddenError(error: unknown): boolean {
  if (!error) return false;
  if ((error as { status?: number }).status === 403) return true;
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  return message.includes("forbidden") || message.includes("permission");
}
