import type { ScheduledMatchSummary } from "@footconnect/shared";
import type { RepositoryContext } from "../../lib/transaction";
import * as bookingsService from "../bookings/bookings.service";
import * as pitchesService from "../pitches/pitches.service";
import * as teamsService from "../teams/teams.service";
import { findNewPairings, type NewPairing } from "./knockout";
import * as repo from "./tournaments.repository";

type Pairing = NewPairing<repo.TournamentRecord["matches"][number]>;

/**
 * Locks a tournament's Teams, then its Pitches (ADR 0011). Call it with the tournament locked, and
 * before a match of it is: an account deletion takes the Team first too. Returns the Teams that
 * can play.
 */
export async function lockTeamsAndPitches(
  teamIds: string[],
  { matches }: repo.TournamentRecord,
  tx: RepositoryContext,
): Promise<Set<string>> {
  const teams = await teamsService.lockTeams(teamIds, tx);
  await pitchesService.lockPitches([...new Set(matches.map((match) => match.pitchId))], tx);
  return new Set(teams.filter((team) => team.status === "ACTIVE").map((team) => team.id));
}

/**
 * Gives matches their Teams. One whose two Teams are known gets its confirmed Booking and its match,
 * and the Booking takes over the time (ADR 0013). A match that had other Teams loses its Booking
 * first. The caller queues the jobs of the matches returned once it has committed.
 */
export async function savePairings(
  { hostId, pitchOwnerId, format, durationMinutes }: repo.TournamentRecord,
  pairings: Pairing[],
  activeTeamIds: Set<string>,
  now: Date,
  tx: RepositoryContext,
): Promise<ScheduledMatchSummary[]> {
  const scheduled: ScheduledMatchSummary[] = [];
  for (const { match, homeTeamId, awayTeamId } of pairings) {
    await bookingsService.cancelTournamentBookings(
      [match.id],
      { cancelledByUserId: hostId, reason: "A corrected score changed who plays this match" },
      now,
      tx,
    );
    // An archived Team can't play. The match keeps its time until #366 awards a Walkover.
    const canPlay = (teamId: string | null): teamId is string => teamId !== null && activeTeamIds.has(teamId);
    const isBooked = canPlay(homeTeamId) && canPlay(awayTeamId);
    await repo.updateMatch(match.id, { homeTeamId, awayTeamId, holdsTime: !isBooked }, tx);
    if (!isBooked) continue;
    const { pitchId, startAt, endAt } = match;
    scheduled.push(
      await bookingsService.bookTournamentMatch(
        {
          tournamentMatchId: match.id,
          pitchId,
          pitchOwnerId,
          hostId,
          homeTeamId,
          awayTeamId,
          startAt,
          endAt,
          durationMinutes,
          format,
        },
        now,
        tx,
      ),
    );
  }
  return scheduled;
}

/** Sends Teams on to the next round, now that the scores are what they are. Call it with the locks above. */
export async function updateKnockout(
  tournamentId: string,
  activeTeamIds: Set<string>,
  now: Date,
  tx: RepositoryContext,
): Promise<ScheduledMatchSummary[]> {
  const tournament = (await repo.findTournamentById(tournamentId, tx))!;
  // A cancelled tournament still takes the scores of the matches played, and nobody goes on.
  if (tournament.status !== "DRAWN") return [];
  const pairings = findNewPairings(tournament.matches, tournament.drawSeed!, now);
  return savePairings(tournament, pairings, activeTeamIds, now, tx);
}
