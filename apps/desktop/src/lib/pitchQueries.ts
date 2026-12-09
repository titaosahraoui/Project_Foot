import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "./queryKeys";

/**
 * Refreshes what a Pitch edit can change: the Pitch itself and the owner's Pitch list, which Today,
 * the Schedule and the Pitches page share (parity inventory 9.5). The web editors also invalidated
 * `available-slots`, a mobile key this app never reads (9.6), so it is left out.
 */
export async function invalidatePitchQueries(queryClient: QueryClient, pitchId: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.pitch(pitchId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.myPitches() }),
  ]);
}
