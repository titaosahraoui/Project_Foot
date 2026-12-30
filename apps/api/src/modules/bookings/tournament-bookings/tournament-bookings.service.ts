import type { MatchFormat, ScheduledMatchSummary } from "@footconnect/shared";
import type { RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as matchesService from "../../matches/matches.service";
import { updateBookingIfStatus } from "../bookings.repository";
import { recomputeTeamReliability } from "../bookings.service";
import * as repo from "./tournament-bookings.repository";

export { findTournamentBookings as getTournamentBookings } from "./tournament-bookings.repository";

/** A match of a tournament whose two Teams are known. */
export interface TournamentMatchToBook {
  tournamentMatchId: string;
  pitchId: string;
  pitchOwnerId: string;
  hostId: string;
  homeTeamId: string;
  awayTeamId: string;
  startAt: Date;
  endAt: Date;
  durationMinutes: number;
  format: MatchFormat;
}

/**
 * Gives a tournament match its confirmed Booking and its match. The caller holds the Pitch's lock,
 * and stops the tournament match holding the time in the same transaction (ADR 0013). Once that
 * commits, it queues the match's jobs.
 */
export async function bookTournamentMatch(
  { hostId, pitchOwnerId, homeTeamId, awayTeamId, ...match }: TournamentMatchToBook,
  now: Date,
  tx: RepositoryContext,
): Promise<ScheduledMatchSummary> {
  const bookingId = await repo.createTournamentBooking(
    { ...match, organizerUserId: hostId, challengerTeamId: homeTeamId, opponentTeamId: awayTeamId },
    now,
    tx,
  );
  const { startAt, endAt, format } = match;
  return matchesService.scheduleFromConfirmedBooking(
    { bookingId, homeTeamId, awayTeamId, pitchOwnerId, startAt, endAt, format },
    tx,
    { queueJobs: false },
  );
}

/** Cancels the Bookings that hold these matches, and frees their times. No Team is responsible. */
export async function cancelTournamentBookings(
  tournamentMatchIds: string[],
  { cancelledByUserId, reason }: { cancelledByUserId: string; reason: string },
  now: Date,
  tx: RepositoryContext,
): Promise<void> {
  for (const { bookingId } of (await repo.findTournamentBookings(tournamentMatchIds, tx)).values()) {
    const cancelled = await updateBookingIfStatus(
      bookingId,
      "CONFIRMED",
      { status: "CANCELLED_BY_OWNER", cancelledAt: now, cancelledByUserId, cancellationReason: reason },
      tx,
    );
    if (cancelled) {
      await matchesService.cancelMatchByBookingId(bookingId, { cancelledByUserId, responsibleTeamId: null }, tx);
    }
  }
}

/** Records that both Teams came, which a score says. Captains answer for it by disputing the score. */
export async function recordTournamentMatchPlayed(
  { bookingId, ownerId, teamIds }: { bookingId: string; ownerId: string; teamIds: string[] },
  now: Date,
  tx: RepositoryContext,
): Promise<void> {
  await repo.createPlayedReport({ bookingId, ownerId, teamIds }, now, tx);
  for (const teamId of [...teamIds].sort()) await recomputeTeamReliability(teamId, tx);
}

/** An ordinary match can't take a time when one of its Teams plays in a tournament. */
export async function assertNoTournamentMatch(
  teamIds: string[],
  { startAt, endAt }: { startAt: Date; endAt: Date },
  tx: RepositoryContext,
): Promise<void> {
  const team = await repo.findTeamInTournamentMatch({ teamIds, from: startAt, to: endAt }, tx);
  if (team) throw new HttpError(409, `${team.name} has a tournament match at this time`, "INVENTORY_CONFLICT");
}

/** For the commands of an ordinary Booking. Installed apps still offer them on a tournament match. */
export function assertNotTournamentMatch(
  { tournamentMatchId }: { tournamentMatchId: string | null },
  message: string,
): void {
  if (tournamentMatchId) throw new HttpError(409, `This is a tournament match. ${message}`, "STATE_CONFLICT");
}
