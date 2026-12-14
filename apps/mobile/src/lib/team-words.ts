import type { TeamReliabilitySummary } from "@footconnect/shared";

const MINUS = "\u2212";

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "−1 Elo after the draw with Casbah United", from a rating history entry. */
export function ratingChangeSentence(entry: {
  ratingChange: number;
  actualScore: number | string;
  opponent?: { name: string };
}): string {
  const change = entry.ratingChange < 0 ? `${MINUS}${Math.abs(entry.ratingChange)}` : `+${entry.ratingChange}`;
  const score = Number(entry.actualScore);
  const [result, link] = score >= 1 ? ["win", "against"] : score <= 0 ? ["loss", "to"] : ["draw", "with"];
  const against = entry.opponent ? ` ${link} ${entry.opponent.name}` : "";
  return `${change} Elo after the ${result}${against}`;
}

/** "92% reliable", with its counts, or "New Team" before a completed match. */
export function reliabilityWords(r: TeamReliabilitySummary | null | undefined): { headline: string; detail: string } {
  if (!r || r.percentage === null) return { headline: "New Team", detail: "No completed match yet" };
  return {
    headline: `${r.percentage}% reliable`,
    detail: [
      `${r.completed} played`,
      plural(r.lateCancellations, "late cancellation", "late cancellations"),
      plural(r.noShows, "no-show", "no-shows"),
    ].join(" · "),
  };
}

/** "7 W · 2 D · 1 L" on screen, "7 wins, 2 draws, 1 loss" for screen readers. */
export function recordWords(r: { wins: number; draws: number; losses: number }): { text: string; label: string } {
  return {
    text: `${r.wins} W · ${r.draws} D · ${r.losses} L`,
    label: [plural(r.wins, "win", "wins"), plural(r.draws, "draw", "draws"), plural(r.losses, "loss", "losses")].join(", "),
  };
}

/** The Team's place on the Algiers leaderboard. */
export function rankWords(rank: number | null): string {
  return rank === null ? "Not ranked yet" : `No. ${rank} in Algiers`;
}
