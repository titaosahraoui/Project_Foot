import { api } from "./api";
import type { TournamentToAnswer } from "./needsAction";

/** The tournaments whose draw hasn't been made, with the Teams of those where some wait for an answer. */
export async function getTournamentsToAnswer(): Promise<TournamentToAnswer[]> {
  const hosted = await api.listHostedTournaments();
  return Promise.all(
    hosted
      .filter((tournament) => tournament.status === "OPEN")
      .map(async (tournament) => ({ tournament, entries: tournament.waiting > 0 ? await api.listTournamentEntries(tournament.id) : [] })),
  );
}
