import type { MatchChallengeDetail } from "@footconnect/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { queryKeys } from "../../lib/query-keys";

/** The challenge the flow books for, and its agreed window in minutes. */
export function useBookingChallenge(
  challengeId: string,
  initial?: MatchChallengeDetail,
) {
  const query = useQuery({
    queryKey: queryKeys.challenge(challengeId),
    queryFn: () => api.getChallenge(challengeId),
    initialData: initial,
  });
  const challenge = query.data;
  const windowMinutes = challenge
    ? Math.round(
        (Date.parse(challenge.endAt) - Date.parse(challenge.startAt)) / 60_000,
      )
    : 0;
  return { query, challenge, windowMinutes };
}
