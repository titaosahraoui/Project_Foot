import type { QueryClient } from "@tanstack/react-query";
import type { Tournament } from "@footconnect/shared";
import { api } from "./api";
import { invalidateOwnerBookingQueries } from "./bookingQueries";
import type { TournamentToAnswer } from "./needsAction";
import { queryKeys } from "./queryKeys";
import { hostedMatches, type HostedMatch } from "./tournamentMatches";

/** The tournaments that need something from their Host, with the Teams that wait for an answer and the matches that miss a score. */
export async function getTournamentsToAnswer(): Promise<TournamentToAnswer[]> {
  const hosted = await api.listHostedTournaments();
  return Promise.all(
    hosted
      .filter((tournament) => tournament.status === "OPEN" || tournament.scoresToEnter > 0)
      .map(async (tournament) => {
        const [entries, detail] = await Promise.all([
          tournament.status === "OPEN" && tournament.waiting > 0 ? api.listTournamentEntries(tournament.id) : [],
          tournament.scoresToEnter > 0 ? api.getTournament(tournament.id) : null,
        ]);
        return { tournament, entries, detail };
      }),
  );
}

/** The matches of the owner's tournaments that have time on their Pitches in from..to. */
export async function getTournamentMatches(range: { from: string; to: string }): Promise<HostedMatch[]> {
  const hosted = await api.listHostedTournaments();
  const inRange = hosted.filter((tournament) => tournament.startAt < range.to && tournament.endAt > range.from);
  return hostedMatches(await Promise.all(inRange.map((tournament) => api.getTournament(tournament.id))), range);
}

/** Refreshes everything a command on a tournament can change: its matches take time from the Pitches. */
export async function refreshTournaments(queryClient: QueryClient, saved?: Tournament): Promise<void> {
  if (saved) queryClient.setQueryData(queryKeys.tournament(saved.id), saved);
  await Promise.all([queryClient.invalidateQueries({ queryKey: queryKeys.tournamentsAll() }), invalidateOwnerBookingQueries(queryClient)]);
}
