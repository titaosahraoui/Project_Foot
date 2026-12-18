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
