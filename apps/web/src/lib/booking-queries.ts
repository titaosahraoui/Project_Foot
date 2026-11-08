import type { QueryClient } from "@tanstack/react-query";

/**
 * Consolidates invalidation of owner booking, schedule and action queue queries.
 */
export async function invalidateOwnerBookingQueries(
  queryClient: QueryClient,
  options?: { bookingId?: string; matchId?: string | null; teamIds?: (string | null | undefined)[] },
): Promise<void> {
  const invalidations: Promise<void>[] = [
    queryClient.invalidateQueries({ queryKey: ["owner-bookings"] }),
    queryClient.invalidateQueries({ queryKey: ["owner-pending-count"] }),
    queryClient.invalidateQueries({ queryKey: ["owner-today-bookings"] }),
    queryClient.invalidateQueries({ queryKey: ["owner-schedule-bookings"] }),
    queryClient.invalidateQueries({ queryKey: ["viewer-action-queue"] }),
    queryClient.invalidateQueries({ queryKey: ["owner-actions"] }),
  ];

  if (options?.bookingId) {
    invalidations.push(
      queryClient.invalidateQueries({
        queryKey: ["booking-detail", options.bookingId],
      }),
    );
  }

  if (options?.matchId) {
    invalidations.push(
      queryClient.invalidateQueries({
        queryKey: ["match-result-status", options.matchId],
      }),
    );
  }

  if (options?.teamIds) {
    for (const teamId of options.teamIds) {
      if (teamId) {
        invalidations.push(
          queryClient.invalidateQueries({
            queryKey: ["team-reliability", teamId],
          }),
        );
      }
    }
  }

  await Promise.all(invalidations);
}
