import { TOURNAMENT_DISPUTE_HOURS, type MatchFormat } from "@footconnect/shared";
import { logLifecycleTransition, metrics } from "../../../lib/observability";
import { tryEnqueueLifecycleJob } from "../../../lib/queue";
import type { RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as matchesService from "../../matches/matches.service";
import * as notificationsService from "../../notifications/notifications.service";
import { recomputeTeamReliability } from "../bookings.service";
import * as repo from "./tournament-bookings.repository";

export {
  findBookedTournamentMatch,
  findTournamentBookings as getTournamentBookings,
} from "./tournament-bookings.repository";

/** A match of a tournament whose two Teams are known. */
export interface TournamentMatchToBook {
  tournamentMatchId: string;
  pitchId: string;
  pitchOwnerId: string;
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
    matches.map(({ pitchOwnerId, homeTeamId, awayTeamId, ...match }) => ({
      ...match,
      // Also when a Player hosts: the matches and their times are up to the Pitch Owner.
      organizerUserId: pitchOwnerId,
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
    now,
    tx,
  );
}

/**
 * Another time or Pitch for a Booking and its match, which stay confirmed, and tells both Teams why.
 * The caller holds both Pitches' locks, has checked the calendar, and queues the match's jobs once
 * it has committed.
 */
export async function moveTournamentBooking(
  { bookingId, matchId }: { bookingId: string; matchId: string },
  { reason, ...time }: { pitchId: string; startAt: Date; endAt: Date; reason: string },
  tx: RepositoryContext,
): Promise<matchesService.NewMatch> {
  await repo.moveBooking(bookingId, time, tx);
  return matchesService.moveScheduledMatch(matchId, { ...time, reason }, tx);
}

/**
 * Cancels the Bookings that hold these matches. The caller holds the Teams' locks. Returns the
 * tournament matches whose times that freed. A Team that withdrew is responsible for each, but the
 * withdrawal is what counts for its reliability, once (`recomputeTeamReliability`).
 */
export async function cancelTournamentBookings(
  tournamentMatchIds: string[],
  cancellation: repo.TournamentCancellation,
  now: Date,
  tx: RepositoryContext,
): Promise<Set<string>> {
  const cancelled = await repo.cancelTournamentBookings(tournamentMatchIds, cancellation, now, tx);
  await matchesService.cancelMatchesByBookingIds(
    cancelled.map((booking) => booking.id),
    cancellation,
    tx,
  );
  return new Set(cancelled.map((booking) => booking.tournamentMatchId));
}

/**
 * Records that both Teams came, which a score says. Captains answer for it by disputing the score.
 * Changes nothing when an Admin has already decided it, after a disputed no-show.
 */
export async function recordTournamentMatchPlayed(
  attendance: repo.TournamentAttendance,
  now: Date,
  tx: RepositoryContext,
): Promise<void> {
  const everyoneCame = { absentTeamIds: [], excused: false, respondBy: now };
  if (!(await repo.createAttendanceReport(attendance, everyoneCame, now, tx))) return;
  for (const teamId of [...attendance.teamIds].sort()) await recomputeTeamReliability(teamId, tx);
}

/**
 * Records that one or both Teams of a tournament match didn't come. As with an ordinary Booking,
 * their Captains can dispute it for 24 hours, and it counts after that, unless it's excused.
 * Once the caller has committed, it queues the end of that time with `queueNoShows`.
 */
export async function recordTournamentNoShow(
  { absentTeamIds, excused, ...attendance }: repo.TournamentAttendance & { absentTeamIds: string[]; excused: boolean },
  now: Date,
  tx: RepositoryContext,
): Promise<ReportedNoShows> {
  const { bookingId, ownerId, teamIds } = attendance;
  const respondBy = new Date(now.getTime() + TOURNAMENT_DISPUTE_HOURS * 3_600_000);
  const absent = await repo.createAttendanceReport(attendance, { absentTeamIds, excused, respondBy }, now, tx);
  if (!absent) throw new HttpError(409, "Who came to this match has already been decided", "CONFLICT");
  for (const { id: outcomeId, teamId } of absent) {
    metrics.incrementCounter("no_show");
    logLifecycleTransition({
      actorId: ownerId,
      bookingId,
      teamId,
      transition: "outcome.no_show",
      previousState: null,
      nextState: "NO_SHOW",
    });
    await notificationsService.recordOutboxEvent(
      `outcome:reported:${outcomeId}`,
      "outcome.reported",
      { outcomeId, bookingId, teamId, pitchOwnerId: ownerId },
      tx,
    );
  }
  for (const teamId of teamIds.filter((id) => !absentTeamIds.includes(id))) await recomputeTeamReliability(teamId, tx);
  return { outcomeIds: absent.map((outcome) => outcome.id), respondBy };
}

export interface ReportedNoShows {
  outcomeIds: string[];
  respondBy: Date;
}

export async function queueNoShows({ outcomeIds, respondBy }: ReportedNoShows): Promise<void> {
  for (const id of outcomeIds) await tryEnqueueLifecycleJob("outcome-finalization", id, respondBy);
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
