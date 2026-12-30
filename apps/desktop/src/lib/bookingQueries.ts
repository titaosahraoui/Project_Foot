import type { QueryClient } from "@tanstack/react-query";
import type { DirectBooking } from "@footconnect/shared";
import { api } from "./api";
import { queryKeys } from "./queryKeys";

interface InvalidateOptions {
  bookingId?: string;
  matchId?: string | null;
  teamIds?: (string | null | undefined)[];
}

/**
 * Refreshes everything a Booking or Direct Booking command can change: the owner's lists, the Schedule, the
 * action queue (and so the Requests badge) and Insights, plus the given Booking, match result and Teams.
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
    queryKeys.insightsAll(),
  ];
  if (options.bookingId) keys.push(queryKeys.bookingDetail(options.bookingId));
  if (options.matchId) keys.push(queryKeys.matchResultStatus(options.matchId));
  for (const teamId of options.teamIds ?? []) {
    if (teamId) keys.push(queryKeys.teamReliability(teamId));
  }
  await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

/** Every Direct Booking in a time range. The API sends at most 100 at once, and a calendar with some missing looks free. */
export async function getAllDirectBookings(range: { from: string; to: string; pitchId?: string }): Promise<DirectBooking[]> {
  const all: DirectBooking[] = [];
  for (let page = 1; ; page++) {
    const { items } = await api.getDirectBookings({ ...range, page, pageSize: 100 });
    all.push(...items);
    if (items.length < 100) return all;
  }
}
