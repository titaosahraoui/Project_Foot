import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "./queryKeys";

/** Refreshes the Admin's Pitch Owners list after creating an account or resetting its temporary password. */
export async function invalidateAdminPitchOwners(queryClient: QueryClient): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: queryKeys.adminPitchOwners() });
}

/** Refreshes Booking outcome disputes, the affected Team's reliability, and the action queue after adjudication. */
export async function invalidateAdminBookingDisputes(
  queryClient: QueryClient,
  teamId?: string | null,
): Promise<void> {
  const keys: (readonly unknown[])[] = [
    queryKeys.adminDisputesAll(),
    queryKeys.viewerActionQueue(),
  ];
  if (teamId) keys.push(queryKeys.adminTeamReliability(teamId));
  await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

/** Refreshes match result disputes, the match's result status, and the match fixture after adjudication. */
export async function invalidateAdminMatchDisputes(
  queryClient: QueryClient,
  matchId?: string | null,
): Promise<void> {
  const keys: (readonly unknown[])[] = [queryKeys.adminMatchDisputesAll()];
  if (matchId) {
    keys.push(queryKeys.matchResultStatus(matchId), queryKeys.match(matchId));
  }
  await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}
