import type { DeleteAccountDto } from "@footconnect/shared";
import { deleteIdempotentResults } from "../../../lib/idempotency";
import { logLifecycleTransition } from "../../../lib/observability";
import { withTransaction } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as authService from "../../auth/auth.service";
import * as externalSignInService from "../../auth/external-sign-in/external-sign-in.service";
import * as mySignInMethodsService from "../../auth/my-sign-in-methods/my-sign-in-methods.service";
import * as bookingsService from "../../bookings/bookings.service";
import * as matchesService from "../../matches/matches.service";
import * as matchmakingService from "../../matchmaking/matchmaking.service";
import * as notificationsService from "../../notifications/notifications.service";
import * as teamsService from "../../teams/teams.service";
import * as tournamentsService from "../../tournaments/tournaments.service";
import * as repo from "./account-deletion.repository";

/** A Player deletes their own account, after confirming it with a Sign-in method. */
export async function deleteOwnAccount(
  userId: string,
  { newCaptains, ...input }: DeleteAccountDto,
  now: Date = new Date(),
): Promise<void> {
  const confirmation = await mySignInMethodsService.checkConfirmation(userId, input);
  await deleteAccount(userId, confirmation, newCaptains, now);
}

export interface PlayerDeletionPlan {
  userId: string;
  displayName: string;
  /** Teams they captain that have other Players. `newCaptainId` is null until one is chosen. */
  toHandOver: {
    id: string;
    name: string;
    players: { userId: string; displayName: string }[];
    newCaptainId: string | null;
  }[];
  /** Names of active Teams nobody else is in. */
  toArchive: string[];
  /** Names of the Teams they only leave. */
  toLeave: string[];
}

/** What deleting this Player's account would do to their Teams, for staff. Changes nothing. */
export async function planPlayerDeletion(
  email: string,
  newCaptains: DeleteAccountDto["newCaptains"],
): Promise<PlayerDeletionPlan> {
  const account = await repo.findAccountByEmail(email);
  if (!account) throw new HttpError(404, `No account uses ${email}.`);
  if (account.roles.some((role) => role !== "PLAYER")) {
    throw new HttpError(403, `${email} isn't a Player. Only a Player's account can be deleted.`);
  }

  const plan: PlayerDeletionPlan = {
    userId: account.id,
    displayName: account.displayName,
    toHandOver: [],
    toArchive: [],
    toLeave: [],
  };
  for (const { id, name, status, members } of await teamsService.getMyTeams(account.id)) {
    const players = members.filter((member) => member.userId !== account.id);
    const isCaptain = members.some(
      (member) => member.userId === account.id && member.teamRole === "CAPTAIN",
    );
    if (!isCaptain) plan.toLeave.push(name);
    else if (players.length > 0) plan.toHandOver.push({ id, name, players, newCaptainId: null });
    else if (status === "ACTIVE") plan.toArchive.push(name);
  }

  for (const { teamId, userId } of newCaptains) {
    const team = plan.toHandOver.find(({ id }) => id === teamId);
    if (!team) throw new HttpError(409, `${teamId} isn't a Team that needs a new Captain.`);
    if (!team.players.some((player) => player.userId === userId)) {
      throw new HttpError(409, `${userId} isn't another Player of ${team.name}.`);
    }
    team.newCaptainId = userId;
  }
  return plan;
}

/** Deletes a Player's account for staff, as planned. Refused if their Teams changed meanwhile. */
export async function deletePlayer(plan: PlayerDeletionPlan, now: Date = new Date()): Promise<void> {
  const newCaptains = plan.toHandOver.flatMap(({ id, newCaptainId }) =>
    newCaptainId ? [{ teamId: id, userId: newCaptainId }] : [],
  );
  await deleteAccount(plan.userId, undefined, newCaptains, now);
}

/**
 * Erases the person and keeps the matches (ADR 0008). The Captain of each Team takes over what the
 * Player left unfinished there, and a Team left without a Player is archived and its upcoming
 * Bookings cancelled. The Pitch Owner takes over a tournament they host. All of it happens, or none, and then such a Team withdraws from its
 * tournaments (`queueWithdrawals`). `confirmation` is how the Player confirmed it;
 * staff give none.
 */
async function deleteAccount(
  userId: string,
  confirmation: mySignInMethodsService.CheckedConfirmation | undefined,
  newCaptains: DeleteAccountDto["newCaptains"],
  now: Date,
): Promise<void> {
  const archivedTeamIds = await withTransaction(async (tx) => {
    const account = await repo.lockAccount(userId, tx);
    if (!account || account.deletedAt) throw new HttpError(401, "User no longer exists");
    if (confirmation) {
      if ("identity" in confirmation && account.passwordHash !== null) {
        throw new HttpError(409, "Your account has a password. Confirm with that.");
      }
      await mySignInMethodsService.redeemConfirmation(userId, confirmation, tx);
    }

    // A tournament is locked before its Teams (ADR 0011).
    await tournamentsService.lockTournamentsOfHost(userId, tx);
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

    await tournamentsService.handOverTournaments(userId, now, tx);
    await bookingsService.eraseBookingTexts(userId, tx);
    await matchesService.eraseMatchTraces(userId, now, tx);
    await deleteIdempotentResults(userId, tx);
    await externalSignInService.disconnectAll(userId, now, tx);
    await authService.endAllSessions(userId, tx);
    // After the sessions and phones: signing out locks a phone before what is on its way there.
    await notificationsService.deleteNotificationsOf(userId, tx);
    await repo.eraseAccount(userId, now, tx);
    return emptyTeamIds;
  });
  await tournamentsService.queueWithdrawals(archivedTeamIds);

  logLifecycleTransition({
    actorId: userId,
    transition: "account.delete",
    previousState: "ACTIVE",
    nextState: "DELETED",
  });
}
