import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Tournament } from "@footconnect/shared";
import { useCommandKeys } from "@/lib/idempotency";
import { isRefusal } from "@/lib/newTournament";
import { refreshTournaments } from "@/lib/tournamentQueries";

interface TournamentCommand<T> {
  run: (input: T, idempotencyKey: string) => Promise<Tournament>;
  success: string;
  onSaved?: () => void;
}

/** One command on a match of a tournament. After a lost answer, the same input goes out with the same key. */
export function useTournamentCommand<T>({ run, success, onSaved }: TournamentCommand<T>) {
  const queryClient = useQueryClient();
  const { keyFor, settle } = useCommandKeys();
  return useMutation({
    mutationFn: (input: T) => run(input, keyFor(JSON.stringify(input))),
    // Neither waits for the refresh: the panel can't be closed while a command is pending.
    onSuccess: (tournament, input) => {
      // Moving a match back to a time it had before is a new command.
      settle(JSON.stringify(input));
      toast.success(success);
      onSaved?.();
      void refreshTournaments(queryClient, tournament);
    },
    onError: (err, input) => {
      if (!isRefusal(err)) return;
      settle(JSON.stringify(input));
      // The match may have a score or another time by now.
      void refreshTournaments(queryClient);
    },
  });
}
