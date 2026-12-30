import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ProposeTournamentScheduleInput, PublishTournamentInput, Tournament, TournamentSchedule } from "@footconnect/shared";
import { api } from "@/lib/api";
import { invalidateOwnerBookingQueries } from "@/lib/bookingQueries";
import { useCommandKeys } from "@/lib/idempotency";
import { LIVE_REFRESH_MS } from "@/lib/liveRefresh";
import {
  checkInput,
  checkScheduleOptions,
  closesAtOf,
  findObstacles,
  isRefusal,
  moveMatch,
  readRefusedSchedule,
  timesKey,
  type MatchTime,
  type NewTournamentForm,
  type TournamentDetails,
} from "@/lib/newTournament";
import { queryKeys } from "@/lib/queryKeys";

/** The warnings are no longer those the Host agreed to. Nothing was sent. */
class WarningsChanged extends Error {}

const messageOf = (err: unknown, fallback: string) => (err instanceof Error && err.message) || fallback;

/**
 * The times of a tournament before it's published: proposed by the API, moved by the Host, and checked against
 * the calendar while they are on screen. They belong to the Pitches, days and hours they were proposed for.
 */
export function useNewTournament(form: NewTournamentForm, onPublished: (tournament: Tournament) => void) {
  const queryClient = useQueryClient();
  const { keyFor } = useCommandKeys();
  const [times, setTimes] = useState<{ key: string; matches: TournamentSchedule["matches"]; isMoved: boolean } | null>(null);
  /** What was sent when no answer came back. It may be published, and its own matches would then look like clashes. */
  const [unanswered, setUnanswered] = useState<PublishTournamentInput | null>(null);

  const options = checkScheduleOptions(form);
  const closesAt = closesAtOf(form);
  const planned = times && options.ok && times.key === timesKey(options.input) ? times : null;
  const input = planned && closesAt ? checkInput(form, closesAt, planned.matches) : null;
  const queryKey = queryKeys.tournamentScheduleCheck(input);
  const queryFn = () => api.checkTournamentSchedule(input!);

  const proposing = useMutation({
    mutationFn: (wanted: ProposeTournamentScheduleInput) => api.proposeTournamentSchedule(wanted),
    onSuccess: (proposed, wanted) => {
      queryClient.setQueryData(queryKeys.tournamentScheduleCheck(checkInput(wanted, wanted.closesAt, proposed.matches)), proposed);
      setTimes({ key: timesKey(wanted), matches: proposed.matches, isMoved: false });
    },
  });

  const publishing = useMutation({
    mutationFn: async ({ sent, question }: { sent: PublishTournamentInput; question: string | null }) => {
      if (question !== null && sent.acceptWarnings) {
        const now = await queryClient.fetchQuery({ queryKey, queryFn, staleTime: 0 });
        if (findObstacles(now.matches).question !== question) throw new WarningsChanged();
      }
      try {
        return await api.publishTournament(sent, keyFor(JSON.stringify(sent)));
      } catch (err) {
        setUnanswered(isRefusal(err) ? null : sent);
        throw err;
      }
    },
    onSuccess: async (tournament) => {
      onPublished(tournament);
      await Promise.all([queryClient.invalidateQueries({ queryKey: queryKeys.tournamentsAll() }), invalidateOwnerBookingQueries(queryClient)]);
    },
    onError: (err) => {
      const refused = readRefusedSchedule(err);
      if (refused) queryClient.setQueryData(queryKey, refused);
    },
  });

  const check = useQuery({
    queryKey,
    queryFn,
    enabled: input !== null && !publishing.isPending && unanswered === null,
    refetchInterval: LIVE_REFRESH_MS,
    retry: (count, err) => !isRefusal(err) && count < 3,
  });
  // The answer names what these times break, such as a Team that plays twice on one day.
  const problem = input && check.isError && isRefusal(check.error) ? messageOf(check.error, "These times can't be a tournament.") : null;
  const obstacles = input && check.data && !problem ? findObstacles(check.data.matches) : null;

  function publishError(): string | null {
    const { error } = publishing;
    if (!error) return null;
    if (unanswered) return "FootConnect didn't answer, so the tournament may be published already. Try again: it's never published twice.";
    if (error instanceof WarningsChanged || readRefusedSchedule(error)) return "Nothing was published, because the calendar changed. Look at the matches again.";
    return messageOf(error, "The tournament could not be published. Try again.");
  }

  return {
    /** The matches at the times on screen, or null while there are none for these Pitches, days and hours. */
    matches: planned ? (obstacles && check.data ? check.data.matches : planned.matches) : null,
    isMoved: planned?.isMoved ?? false,
    /** What stands in the way, or null while that isn't known. */
    obstacles,
    problem,
    isChecking: input !== null && check.isFetching && !check.data,
    checkFailed: input !== null && check.isError && !problem && !check.data,
    checkAgain: () => void check.refetch(),
    propose: (wanted: ProposeTournamentScheduleInput) => proposing.mutateAsync(wanted),
    isProposing: proposing.isPending,
    proposeError: proposing.isError ? messageOf(proposing.error, "The times could not be proposed. Try again.") : null,
    move: (number: number, time: MatchTime) =>
      setTimes((current) => current && { ...current, isMoved: true, matches: moveMatch(current.matches, number, time) }),
    /** Publishes the times on screen. After a lost answer it sends the same thing again. */
    publish(details: TournamentDetails) {
      if (publishing.isPending) return;
      if (unanswered) return publishing.mutate({ sent: unanswered, question: null });
      if (!input || !obstacles || obstacles.clashing.length > 0) return;
      publishing.mutate({ sent: { ...details, matches: input.matches, acceptWarnings: obstacles.warned.length > 0 }, question: obstacles.question });
    },
    isPublishing: publishing.isPending,
    /** An answer is missing, so only the same request can be sent again. */
    isUnanswered: unanswered !== null,
    publishError: publishError(),
    /** The Host goes back to change something: the last answer is no longer about it. */
    resetPublishing() {
      setUnanswered(null);
      publishing.reset();
    },
  };
}

export type NewTournamentState = ReturnType<typeof useNewTournament>;
