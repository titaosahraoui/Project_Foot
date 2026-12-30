import type { QueryClient } from "@tanstack/react-query";
import type { DirectBooking, InsightsBooking, InsightsQuery } from "@footconnect/shared";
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

/**
 * Every item of a paged list. The API sends at most 100 at once. A new total means that an item came or went
 * in between, which moves the others to another page, so it starts again.
 */
async function getAll<T>(getPage: (paging: { page: number; pageSize: number }) => Promise<{ items: T[]; total: number }>): Promise<T[]> {
  const all: T[] = [];
  let firstTotal: number | null = null;
  for (let page = 1; ; page++) {
    const { items, total } = await getPage({ page, pageSize: 100 });
    if (total !== (firstTotal ??= total)) return getAll(getPage);
    all.push(...items);
    if (items.length < 100) return all;
  }
}

/** Every Direct Booking in a time range: a calendar with some missing looks free. */
export function getAllDirectBookings(range: { from: string; to: string; pitchId?: string }): Promise<DirectBooking[]> {
  return getAll((paging) => api.getDirectBookings({ ...range, ...paging }));
}

/** Every Booking behind the Insights numbers, or only the unpaid ones, in order of time. */
export function getAllInsightsBookings(query: InsightsQuery & { unpaid?: boolean }): Promise<InsightsBooking[]> {
  return getAll((paging) => api.getInsightsBookings({ ...query, ...paging }));
}
