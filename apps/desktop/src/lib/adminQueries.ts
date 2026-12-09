import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "./queryKeys";

/** Refreshes the Admin's Pitch Owners list after creating an account or resetting its temporary password. */
export async function invalidateAdminPitchOwners(queryClient: QueryClient): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: queryKeys.adminPitchOwners() });
}
