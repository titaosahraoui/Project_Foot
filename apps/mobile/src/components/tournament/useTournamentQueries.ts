import type { TournamentEntry, TournamentHosting, TournamentProposal } from "@footconnect/shared";
import { useIsFocused } from "@react-navigation/native";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { queryKeys } from "../../lib/query-keys";

// Every one of these pauses while its page is under another, and is read again when it's back in
// front. While somebody else has to act, it's also read every 15 seconds.
const WAITING_MS = 15_000;
const isWaiting = (status: TournamentProposal["status"] | NonNullable<TournamentHosting["current"]>["status"] | undefined) =>
  status === "PROPOSED" || status === "OFFERED";

/** The tournament, shared by its page and the sheets and forms over it. */
export function useTournament(id: string) {
  return useQuery({ queryKey: queryKeys.tournament(id), queryFn: () => api.getPlayerTournament(id), subscribed: useIsFocused() });
}

/** Every Team that asked. Only the Host and the Pitch Owner can read them. `canAsk`: more can come. */
export function useTournamentEntries(id: string, isHost: boolean, canAsk = false) {
  return useQuery({
    queryKey: queryKeys.tournamentEntries(id),
    queryFn: () => api.listTournamentEntries(id),
    enabled: isHost,
    subscribed: useIsFocused(),
    refetchInterval: canAsk && WAITING_MS,
  });
}

/** Whether the Player can host, and the tournament they host. */
export function useHosting() {
  return useQuery({
    queryKey: queryKeys.tournamentHosting,
    queryFn: () => api.getTournamentHosting(),
    subscribed: useIsFocused(),
    refetchInterval: ({ state }) => isWaiting(state.data?.current?.status) && WAITING_MS,
  });
}

export function useProposal(id: string) {
  return useQuery({
    queryKey: queryKeys.tournamentProposal(id),
    queryFn: () => api.getTournamentProposal(id),
    subscribed: useIsFocused(),
    refetchInterval: ({ state }) => isWaiting(state.data?.status) && WAITING_MS,
  });
}

/** After a Team or the Host changes a tournament: its page, its Entries, and Play. */
export function refreshTournament(queryClient: QueryClient, id: string): void {
  void queryClient.invalidateQueries({ queryKey: queryKeys.tournament(id) });
  void queryClient.invalidateQueries({ queryKey: queryKeys.tournamentEntries(id) });
  void queryClient.invalidateQueries({ queryKey: queryKeys.tournaments() });
  void queryClient.invalidateQueries({ queryKey: queryKeys.tournamentHosting });
}

/** After the Host's command on an Entry: its row shows it before its buttons can be pressed again. */
export function showEntry(queryClient: QueryClient, saved: TournamentEntry): void {
  queryClient.setQueryData<TournamentEntry[]>(queryKeys.tournamentEntries(saved.tournamentId), (entries) =>
    entries?.map((entry) => (entry.id === saved.id ? saved : entry)),
  );
}

/** After a proposal changes: its page shows the new state at once, and Play follows. */
export function showProposal(queryClient: QueryClient, proposal: TournamentProposal): void {
  queryClient.setQueryData(queryKeys.tournamentProposal(proposal.id), proposal);
  void queryClient.invalidateQueries({ queryKey: queryKeys.tournaments() });
  void queryClient.invalidateQueries({ queryKey: queryKeys.tournamentHosting });
}
