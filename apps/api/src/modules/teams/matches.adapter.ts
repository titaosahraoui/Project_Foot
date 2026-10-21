import * as matchesService from "../matches/matches.service";

/**
 * Adapter for checking future matches for a team.
 * Delegates to matches.service.hasFutureConfirmedMatch.
 */
export async function hasConfirmedFutureMatches(teamId: string): Promise<boolean> {
  return matchesService.hasFutureConfirmedMatch(teamId);
}
