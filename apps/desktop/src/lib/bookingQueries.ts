import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "./queryKeys";

interface InvalidateOptions {
  bookingId?: string;
  matchId?: string | null;
  teamIds?: (string | null | undefined)[];
}

/**
 * Refreshes everything a Booking or Direct Booking command can change: the owner's lists, the Schedule, the
 * action queue (and so the Requests badge), plus the given Booking, match result and Teams.
 */
export async function invalidateOwnerBookingQueries(
  queryClient: QueryClient,
  options: InvalidateOptions = {},
): Promise<void> {
  const keys: (readonly unknown[])[] = [
    queryKeys.ownerBookingsAll(),
    queryKeys.ownerTodayBookingsAll(),
    queryKeys.ownerScheduleBookingsAll(),
    queryKeys.viewerActionQueue(),
    queryKeys.directBookingsAll(),
  ];
  if (options.bookingId) keys.push(queryKeys.bookingDetail(options.bookingId));
  if (options.matchId) keys.push(queryKeys.matchResultStatus(options.matchId));
  for (const teamId of options.teamIds ?? []) {
    if (teamId) keys.push(queryKeys.teamReliability(teamId));
  }
  await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}
