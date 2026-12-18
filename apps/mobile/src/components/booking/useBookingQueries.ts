import type { MatchChallengeDetail } from "@footconnect/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { queryKeys } from "../../lib/query-keys";

/** The challenge the flow books for, and its agreed window in minutes. */
export function useBookingChallenge(challengeId: string, initial?: MatchChallengeDetail) {
  const query = useQuery({
    queryKey: queryKeys.challenge(challengeId),
    queryFn: () => api.getChallenge(challengeId),
    initialData: initial,
  });
  const challenge = query.data;
  const windowMinutes = challenge
    ? Math.round((Date.parse(challenge.endAt) - Date.parse(challenge.startAt)) / 60_000)
    : 0;
  return { query, challenge, windowMinutes };
}

/** A Pitch with its Game Options. */
export function useBookingPitch(pitchId: string) {
  return useQuery({ queryKey: queryKeys.pitch(pitchId), queryFn: () => api.getPitch(pitchId) });
}

/** The Pitch's open Slots for a Game Option inside the challenge's agreed window. */
export function useBookingSlots(
  pitchId: string,
  gameOptionId: string,
  window: { startAt: string; endAt: string } | undefined,
) {
  const params = window ? { from: window.startAt, to: window.endAt, gameOptionId } : undefined;
  return useQuery({
    queryKey: queryKeys.pitchSlots(pitchId, params),
    queryFn: () => api.getAvailableSlots(pitchId, params!),
    enabled: !!params,
  });
}
