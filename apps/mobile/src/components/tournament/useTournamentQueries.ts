import type { TournamentProposal } from "@footconnect/shared";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { queryKeys } from "../../lib/query-keys";

/** The tournament, shared by its page and the sheets and forms over it. */
export function useTournament(id: string) {
  return useQuery({ queryKey: queryKeys.tournament(id), queryFn: () => api.getPlayerTournament(id) });
}

/** Every Team that asked. Only the Host and the Pitch Owner can read them. */
export function useTournamentEntries(id: string, isHost: boolean) {
  return useQuery({ queryKey: queryKeys.tournamentEntries(id), queryFn: () => api.listTournamentEntries(id), enabled: isHost });
}

/** Whether the Player can host, and the tournament they host. */
export function useHosting() {
  return useQuery({ queryKey: queryKeys.tournamentHosting, queryFn: () => api.getTournamentHosting() });
}

export function useProposal(id: string) {
  return useQuery({ queryKey: queryKeys.tournamentProposal(id), queryFn: () => api.getTournamentProposal(id) });
}

/** After a Team or the Host changes a tournament: its page, its Entries, and Play. */
export function refreshTournament(queryClient: QueryClient, id: string): void {
  void queryClient.invalidateQueries({ queryKey: queryKeys.tournament(id) });
  void queryClient.invalidateQueries({ queryKey: queryKeys.tournamentEntries(id) });
  void queryClient.invalidateQueries({ queryKey: queryKeys.tournaments() });
  void queryClient.invalidateQueries({ queryKey: queryKeys.tournamentHosting });
}

/** After a proposal changes: its page shows the new state at once, and Play follows. */
export function showProposal(queryClient: QueryClient, proposal: TournamentProposal): void {
  queryClient.setQueryData(queryKeys.tournamentProposal(proposal.id), proposal);
  void queryClient.invalidateQueries({ queryKey: queryKeys.tournaments() });
  void queryClient.invalidateQueries({ queryKey: queryKeys.tournamentHosting });
}
