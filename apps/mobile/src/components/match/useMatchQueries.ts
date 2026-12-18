import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { queryKeys } from "../../lib/query-keys";

/** The match, shared by the match page and its sheets. */
export function useMatch(matchId: string) {
  return useQuery({ queryKey: queryKeys.match(matchId), queryFn: () => api.getMatch(matchId) });
}

/** The viewer's view of the scores: their own submission, the agreed score and the result. */
export function useMatchResult(matchId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.matchResult(matchId),
    queryFn: () => api.getMatchResultStatus(matchId),
    enabled,
  });
}
