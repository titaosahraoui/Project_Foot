import { CITIES, citySchema, DEFAULT_CITY, type City } from "@footconnect/shared";

/**
 * Which city's Leaderboard shows, and the cities to switch between: the open ones and the viewer's
 * Team's home city, in one fixed order. It opens on the home city. `isHome` says whether the
 * viewer's Team is ranked there: in any other city it has no standing, and isn't Unranked either.
 * An API from before cities sends no open cities and a Team without a city, which means Algiers.
 */
export function cityChoice({
  openCities,
  team,
  chosen,
}: {
  openCities: readonly City[] | undefined;
  team: { city?: City } | undefined;
  /** The city the viewer switched to, or null before they do. */
  chosen: City | null;
}): { cities: City[]; city: City; isHome: boolean } {
  const home = team ? (team.city ?? DEFAULT_CITY) : undefined;
  const offered = new Set([...(openCities ?? [DEFAULT_CITY]), home]);
  const cities = citySchema.options.filter((option) => offered.has(option));
  const city = chosen ?? home ?? cities[0] ?? DEFAULT_CITY;
  return { cities, city, isHome: city === home };
}

/**
 * The leaderboard as the viewer sees it: every row knows whether it's the viewer's Team, and
 * the screen learns where that row is.
 *
 * `viewerUnranked` comes from the viewer's Team rating, not from the list: a Team with no
 * verified match is Unranked. A ranked Team missing from the list sits below the rows the
 * app loaded, and is never called Unranked.
 */
export function leaderboardView<E extends { team: { id: string } }>(
  entries: readonly E[],
  viewerTeamIds: ReadonlySet<string>,
  viewerRating: { matchesPlayed: number } | null,
): { rows: (E & { isViewer: boolean })[]; viewerIndex: number | null; viewerUnranked: boolean } {
  const rows = entries.map((e) => ({ ...e, isViewer: viewerTeamIds.has(e.team.id) }));
  const index = rows.findIndex((r) => r.isViewer);
  return {
    rows,
    viewerIndex: index === -1 ? null : index,
    viewerUnranked: viewerRating !== null && viewerRating.matchesPlayed === 0,
  };
}

interface RankedRow {
  rank: number;
  team: { name: string };
  rating: number;
}

/** The Elo between you and another row, in words: "26 Elo to No. 2, Kouba Stars". */
function gapLine(mine: number, other: RankedRow, side: "above" | "below"): string {
  const gap = Math.abs(Math.round(other.rating - mine));
  const who = `No. ${other.rank}, ${other.team.name}`;
  if (gap === 0) return `Level with ${who}`;
  return side === "above" ? `${gap} Elo to ${who}` : `${gap} Elo ahead of ${who}`;
}

/**
 * The lines under your standing: the Elo to the Team above and ahead of the Team below, "Top of
 * Oran" in first place. An Unranked Team, or one below the rows loaded, has no neighbours to
 * compare with, so no lines.
 */
export function standingLines(
  rows: readonly RankedRow[],
  viewerIndex: number | null,
  city: City,
): string[] {
  if (viewerIndex === null) return [];
  const mine = rows[viewerIndex]!.rating;
  const above = rows[viewerIndex - 1];
  const below = rows[viewerIndex + 1];
  const lines: string[] = [above ? gapLine(mine, above, "above") : `Top of ${CITIES[city].name}`];
  if (below) lines.push(gapLine(mine, below, "below"));
  return lines;
}

/**
 * Your row pinned above the tab bar while it's off screen. A row in the list keeps its rank; a
 * Team below the rows loaded takes its Rank from the Team's rating (16.1). An Unranked Team, or
 * one whose Rank hasn't loaded, is pinned with words instead of a rank. Null when nothing pins.
 */
export function pinnedRow(input: {
  rows: readonly { rank: number }[];
  viewerIndex: number | null;
  viewerVisible: boolean;
  hasTeam: boolean;
  unranked: boolean;
  /** The Team's Rank from its rating, null while Unranked or not loaded. */
  rank: number | null | undefined;
}): { rank: number | null; note: string | null } | null {
  if (!input.hasTeam) return null;
  if (input.viewerIndex !== null) {
    return input.viewerVisible ? null : { rank: input.rows[input.viewerIndex]!.rank, note: null };
  }
  if (input.unranked) return { rank: null, note: "Unranked · Ranked after its first verified match" };
  if (input.rank === null || input.rank === undefined) return { rank: null, note: "Below the Teams shown" };
  return { rank: input.rank, note: null };
}

/** The top three on their plinths, left to right: No. 2, No. 1, No. 3. Fewer when fewer are ranked. */
export function podium<R extends { rank: number }>(rows: readonly R[]): R[] {
  const top = rows.slice(0, 3);
  return [top[1], top[0], top[2]].filter((r): r is R => r !== undefined);
}
