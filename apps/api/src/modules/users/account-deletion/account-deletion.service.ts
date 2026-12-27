import type { DeleteAccountDto } from "@footconnect/shared";
import { deleteIdempotentResults } from "../../../lib/idempotency";
import { logLifecycleTransition } from "../../../lib/observability";
import { withTransaction } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as authService from "../../auth/auth.service";
import * as externalSignInService from "../../auth/external-sign-in/external-sign-in.service";
import * as bookingsService from "../../bookings/bookings.service";
import * as matchesService from "../../matches/matches.service";
import * as matchmakingService from "../../matchmaking/matchmaking.service";
import * as notificationsService from "../../notifications/notifications.service";
import * as teamsService from "../../teams/teams.service";
import * as repo from "./account-deletion.repository";

/** A Player deletes their own account, after giving their password. */
export async function deleteOwnAccount(
  userId: string,
  { password, newCaptains }: DeleteAccountDto,
  now: Date = new Date(),
): Promise<void> {
  const passwordHash = await authService.assertCurrentPassword(userId, password);
  await deleteAccount(userId, passwordHash, newCaptains, now);
}

/**
 * Erases the person and keeps the matches (ADR 0008). The Captain of each Team takes over what the
 * Player left unfinished there, and a Team left without a Player is archived and its upcoming
 * Bookings cancelled. All of it happens, or none.
 */
async function deleteAccount(
  userId: string,
  passwordHash: string,
  newCaptains: DeleteAccountDto["newCaptains"],
  now: Date,
): Promise<void> {
  await withTransaction(async (tx) => {
    const account = await repo.lockAccount(userId, tx);
    if (!account || account.deletedAt) throw new HttpError(401, "User no longer exists");
    // Taken over since the password was checked (ADR 0009): the account is someone else's now.
    if (account.passwordHash !== passwordHash) {
      throw new HttpError(409, "Your password changed meanwhile. Try again.");
    }

    const { captains, emptyTeamIds } = await teamsService.leaveAllTeams(userId, newCaptains, tx);

    // Before handing over, while what they wrote can still be told from what others wrote.
    await matchmakingService.eraseMatchmakingTraces(userId, tx);

    for (const { teamId, captainId } of captains) {
      const handover = { teamId, fromUserId: userId, toUserId: captainId };
      await matchmakingService.handOverMatchmaking(handover, now, tx);
      await bookingsService.handOverBookings(handover, now, tx);
    }
    for (const teamId of emptyTeamIds) {
      await matchmakingService.closeTeamWithoutPlayers(teamId, userId, now, tx);
    }

    await bookingsService.eraseBookingTexts(userId, tx);
    await matchesService.eraseMatchTraces(userId, now, tx);
    await notificationsService.deleteNotificationsOf(userId, tx);
    await deleteIdempotentResults(userId, tx);
    await externalSignInService.disconnectAll(userId, now, tx);
    await authService.endAllSessions(userId, tx);
    await repo.eraseAccount(userId, now, tx);
  });

  logLifecycleTransition({
    actorId: userId,
    transition: "account.delete",
    previousState: "ACTIVE",
    nextState: "DELETED",
  });
}
