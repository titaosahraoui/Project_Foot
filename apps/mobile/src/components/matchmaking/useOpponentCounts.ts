import type { TeamAvailability } from "@footconnect/shared";
import { useQueries } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { queryKeys } from "../../lib/query-keys";

/**
 * How many opponents each open window has, by window id; absent until its first page loads.
 * Recommendations are Captain-only (the API refuses a Player), so pass `enabled: false` for a Player.
 */
export function useOpponentCounts(windows: readonly TeamAvailability[], enabled = true): ReadonlyMap<string, number> {
  const results = useQueries({
    queries: windows.map((w) => ({
      queryKey: queryKeys.recommendations(w.id, { page: 1, pageSize: 1 }),
      queryFn: () => api.getRecommendations(w.id, { page: 1, pageSize: 1 }),
      enabled,
    })),
  });
  const counts = new Map<string, number>();
  results.forEach((r, i) => {
    const w = windows[i];
    if (w && r.data) counts.set(w.id, r.data.total);
  });
  return counts;
}
