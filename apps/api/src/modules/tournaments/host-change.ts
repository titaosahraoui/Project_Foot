import type { RepositoryContext } from "../../lib/transaction";
import { endProposalsOfHost } from "./proposals/proposals.service";
import { announceNewHost, eraseReasonsTold } from "./tournament-messages";
import * as repo from "./tournaments.repository";

/** What happens to a Player's tournament when they delete their account (ADR 0008). */

/** Take it before anything locks their Teams (ADR 0011). */
export { lockTournamentsOfHost } from "./tournaments.repository";

/**
 * The Pitch Owner is the Host from now on, so the tournament can go on, and a proposal or an offer
 * ends. The caller holds `lockTournamentsOfHost`, and their Teams have their new Captains already.
 */
export async function handOverTournaments(hostId: string, now: Date, tx: RepositoryContext): Promise<void> {
  await eraseReasonsTold(await repo.eraseHostTexts(hostId, tx), tx);
  await endProposalsOfHost(hostId, now, tx);
  for (const tournament of await repo.findUnfinishedTournamentsOfHost(hostId, now, tx)) {
    await repo.updateTournament(tournament.id, { hostId: tournament.pitchOwnerId }, tx);
    await announceNewHost(tournament, tx);
  }
}
