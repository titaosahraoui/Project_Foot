import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ProposeTournamentScheduleInput, PublishTournamentInput, TournamentSchedule } from "@footconnect/shared";
import { api } from "@/lib/api";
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
} from "@/lib/newTournament";
import { queryKeys } from "@/lib/queryKeys";
import { refreshTournaments } from "@/lib/tournamentQueries";

/** The warnings are no longer those the owner agreed to. Nothing was sent. */
class WarningsChanged extends Error {}

const messageOf = (err: unknown, fallback: string) => (err instanceof Error && err.message) || fallback;

type WithTimes<T> = T & Required<Pick<PublishTournamentInput, "matches" | "acceptWarnings">>;

/** Where the times go: a tournament to publish, or an offer to the Player who wants to host one. */
interface TimesTarget<Terms, Result> {
  send: (input: WithTimes<Terms>, idempotencyKey: string) => Promise<Result>;
  onSent: (result: Result) => void;
  /** When entries close, for the check, where the form's own leaves time to spare. */
  closesAt?: string;
  words: {
    /** No answer came back, so it may have worked. */
    unanswered: string;
    /** Nothing was sent or saved, because the matches have other clashes or warnings now. */
    calendarChanged: string;
    failed: string;
  };
}

/**
 * The times of a tournament that isn't published yet: proposed by the API, moved by the owner, and checked against
 * the calendar while they are on screen. They belong to the Pitches, days and hours they were proposed for.
 */
export function useNewTournament<Terms extends object, Result>(form: NewTournamentForm, { send, onSent, closesAt: checkedClosesAt, words }: TimesTarget<Terms, Result>) {
  const queryClient = useQueryClient();
  const { keyFor } = useCommandKeys();
  const [times, setTimes] = useState<{ key: string; matches: TournamentSchedule["matches"]; isMoved: boolean } | null>(null);
  /** What was sent when no answer came back. It may be saved, and its own matches would then look like clashes. */
  const [unanswered, setUnanswered] = useState<WithTimes<Terms> | null>(null);

  const options = checkScheduleOptions(form);
  const closesAt = checkedClosesAt ?? closesAtOf(form);
  const planned = times && options.ok && times.key === timesKey(options.input) ? times : null;
  const input = planned && closesAt ? checkInput(form, closesAt, planned.matches) : null;
  const queryKey = queryKeys.tournamentScheduleCheck(input);
  const queryFn = () => api.checkTournamentSchedule(input!);

  const proposing = useMutation({
    mutationFn: (wanted: ProposeTournamentScheduleInput) => api.proposeTournamentSchedule(wanted),
    onSuccess: (proposed, wanted) => {
      queryClient.setQueryData(queryKeys.tournamentScheduleCheck(checkInput(wanted, checkedClosesAt ?? wanted.closesAt, proposed.matches)), proposed);
      setTimes({ key: timesKey(wanted), matches: proposed.matches, isMoved: false });
    },
  });

  const sending = useMutation({
    mutationFn: async ({ sent, question }: { sent: WithTimes<Terms>; question: string | null }) => {
      if (question !== null && sent.acceptWarnings) {
        const now = await queryClient.fetchQuery({ queryKey, queryFn, staleTime: 0 });
        if (findObstacles(now.matches).question !== question) throw new WarningsChanged();
      }
      try {
        return await send(sent, keyFor(JSON.stringify(sent)));
      } catch (err) {
        setUnanswered(isRefusal(err) ? null : sent);
        throw err;
      }
    },
    onSuccess: async (result) => {
      onSent(result);
      await refreshTournaments(queryClient);
    },
    onError: (err) => {
      const refused = readRefusedSchedule(err);
      if (refused) queryClient.setQueryData(queryKey, refused);
    },
  });

  const check = useQuery({
    queryKey,
    queryFn,
    enabled: input !== null && !sending.isPending && unanswered === null,
    refetchInterval: LIVE_REFRESH_MS,
    retry: (count, err) => !isRefusal(err) && count < 3,
  });
  // The answer names what these times break, such as a Team that plays twice on one day.
  const problem = input && check.isError && isRefusal(check.error) ? messageOf(check.error, "These times can't be a tournament.") : null;
  const obstacles = input && check.data && !problem ? findObstacles(check.data.matches) : null;

  function sendError(): string | null {
    const { error } = sending;
    if (!error) return null;
    if (unanswered) return words.unanswered;
    if (error instanceof WarningsChanged || readRefusedSchedule(error)) return words.calendarChanged;
    return messageOf(error, words.failed);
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
    /** Sends the times on screen with the rest. After a lost answer it sends the same thing again. */
    send(terms: Terms) {
      if (sending.isPending) return;
      if (unanswered) return sending.mutate({ sent: unanswered, question: null });
      if (!input || !obstacles || obstacles.clashing.length > 0) return;
      sending.mutate({ sent: { ...terms, matches: input.matches, acceptWarnings: obstacles.warned.length > 0 }, question: obstacles.question });
    },
    isSending: sending.isPending,
    /** An answer is missing, so only the same request can be sent again. */
    isUnanswered: unanswered !== null,
    sendError: sendError(),
    /** The owner goes back to change something: the last answer is no longer about it. */
    resetSending() {
      setUnanswered(null);
      sending.reset();
    },
  };
}

/** Without `send`, which takes what goes with these times. */
export type NewTournamentState = Omit<ReturnType<typeof useNewTournament>, "send">;
