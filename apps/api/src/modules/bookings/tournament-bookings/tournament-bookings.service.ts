import type { MatchFormat } from "@footconnect/shared";
import type { RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as matchesService from "../../matches/matches.service";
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
 * Gives tournament matches their confirmed Bookings and their matches. The caller holds the
 * Pitches' locks, and stops the tournament matches holding the times in the same transaction
 * (ADR 0013). Once that commits, it queues the jobs of the matches.
 */
export async function bookTournamentMatches(
  matches: TournamentMatchToBook[],
  now: Date,
  tx: RepositoryContext,
): Promise<matchesService.NewMatch[]> {
  if (matches.length === 0) return [];
  const bookingIds = await repo.createTournamentBookings(
    matches.map(({ hostId, pitchOwnerId: _pitchOwnerId, homeTeamId, awayTeamId, ...match }) => ({
      ...match,
      organizerUserId: hostId,
      challengerTeamId: homeTeamId,
      opponentTeamId: awayTeamId,
    })),
    now,
    tx,
  );
  return matchesService.scheduleMatches(
    matches.map(({ tournamentMatchId, homeTeamId, awayTeamId, pitchOwnerId, startAt, endAt, format }) => ({
      bookingId: bookingIds.get(tournamentMatchId)!,
      homeTeamId,
      awayTeamId,
      pitchOwnerId,
      startAt,
      endAt,
      format,
    })),
    tx,
  );
}

/**
 * Cancels the Bookings that hold these matches. No Team is responsible. The caller holds the
 * Teams' locks. Returns the tournament matches whose times that freed.
 */
export async function cancelTournamentBookings(
  tournamentMatchIds: string[],
  { cancelledByUserId, reason }: { cancelledByUserId: string; reason: string },
  now: Date,
  tx: RepositoryContext,
): Promise<Set<string>> {
  const cancelled = await repo.cancelTournamentBookings(tournamentMatchIds, { cancelledByUserId, reason }, now, tx);
  await matchesService.cancelMatchesByBookingIds(
    cancelled.map((booking) => booking.id),
    { cancelledByUserId, responsibleTeamId: null },
    tx,
  );
  return new Set(cancelled.map((booking) => booking.tournamentMatchId));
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
export async function assertTeamsFreeOfTournaments(
  teamIds: string[],
  { startAt, endAt }: { startAt: Date; endAt: Date },
  tx: RepositoryContext,
): Promise<void> {
  const team = await repo.findTeamInTournamentMatch({ teamIds, from: startAt, to: endAt }, tx);
  if (team) throw new HttpError(409, `${team.name} has a tournament match at this time`, "INVENTORY_CONFLICT");
}

/**
 * For the commands of an ordinary Booking. Installed apps still offer them on a tournament match.
 * The code isn't STATE_CONFLICT, for which the dashboard shows a message of its own.
 */
export function assertOrdinaryBooking(
  { tournamentMatchId }: { tournamentMatchId: string | null },
  message: string,
): void {
  if (tournamentMatchId) throw new HttpError(409, `This is a tournament match. ${message}`, "CONFLICT");
}
