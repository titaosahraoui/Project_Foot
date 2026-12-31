import { useQuery, type QueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { queryKeys } from "../../lib/query-keys";

/** The tournament, shared by its page and the Ask to enter sheet. */
export function useTournament(id: string) {
  return useQuery({ queryKey: queryKeys.tournament(id), queryFn: () => api.getPlayerTournament(id) });
}

/** After a Team asks or withdraws: the tournament, and Play's list. */
export function refreshTournament(queryClient: QueryClient, id: string): void {
  void queryClient.invalidateQueries({ queryKey: queryKeys.tournament(id) });
  void queryClient.invalidateQueries({ queryKey: queryKeys.tournaments() });
}
