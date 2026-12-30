import type { PitchDetail } from "@footconnect/shared";
import type { RepositoryContext } from "../../lib/transaction";
import * as bookingsService from "../bookings/bookings.service";
import type { NewMatch } from "../matches/matches.service";
import * as pitchesService from "../pitches/pitches.service";
import * as teamsService from "../teams/teams.service";
import { findNewPairings, type NewPairing } from "./knockout";
import * as repo from "./tournaments.repository";

type Pairing = NewPairing<repo.TournamentRecord["matches"][number]>;

/** What `lockTeamsAndPitches` locked. */
export interface TournamentLocks {
  /** The Teams that can play: an archived one can't. */
  activeTeamIds: Set<string>;
  pitches: PitchDetail[];
}

/** The Teams its matches have so far. */
export const teamIdsOf = ({ matches }: repo.TournamentRecord): string[] => [
  ...new Set(matches.flatMap(({ homeTeamId, awayTeamId }) => [homeTeamId, awayTeamId]).filter((id) => id !== null)),
];

/**
 * Locks a tournament's Teams, then its Pitches (ADR 0011). Call it with the tournament locked, and
 * before a match of it is: an account deletion takes the Team first too.
 */
export async function lockTeamsAndPitches(
  teamIds: string[],
  { matches }: repo.TournamentRecord,
  tx: RepositoryContext,
): Promise<TournamentLocks> {
  const teams = await teamsService.lockTeams(teamIds, tx);
  const pitches = await pitchesService.lockPitches([...new Set(matches.map((match) => match.pitchId))], tx);
  return { activeTeamIds: new Set(teams.filter((team) => team.status === "ACTIVE").map((team) => team.id)), pitches };
}

async function isFree(
  { pitchId, startAt, endAt }: Pairing["match"],
  pitches: PitchDetail[],
  tx: RepositoryContext,
): Promise<boolean> {
  const pitch = pitches.find(({ id }) => id === pitchId)!;
  const calendar = await bookingsService.readCalendar(pitch, startAt, endAt, { tx });
  return bookingsService.findObstacles(pitch, calendar, startAt, endAt).clashes.length === 0;
}

/**
 * Gives matches their Teams. One whose two Teams are known gets its confirmed Booking and its match,
 * and the Booking takes over the time (ADR 0013). A match that had other Teams loses its Booking
 * first, cancelled by the user of `changedBy`. The caller queues the jobs of the matches returned
 * once it has committed.
 */
export async function savePairings(
  { hostId, pitchOwnerId, format, durationMinutes }: repo.TournamentRecord,
  pairings: Pairing[],
  { activeTeamIds, pitches }: TournamentLocks,
  changedBy: string,
  now: Date,
  tx: RepositoryContext,
): Promise<NewMatch[]> {
  const freed = await bookingsService.cancelTournamentBookings(
    pairings.map(({ match }) => match.id),
    { cancelledByUserId: changedBy, reason: "A corrected score changed who plays this match" },
    now,
    tx,
  );
  // An archived Team can't play. The match keeps its time until #366 awards a Walkover.
  const canPlay = (teamId: string | null): teamId is string => teamId !== null && activeTeamIds.has(teamId);
  const toBook: bookingsService.TournamentMatchToBook[] = [];
  for (const { match, homeTeamId, awayTeamId } of pairings) {
    const { id: tournamentMatchId, pitchId, startAt, endAt } = match;
    // It let go of its time if its Booking was cancelled before. Something else can have taken it since.
    const hasTime = match.holdsTime || freed.has(match.id) || (await isFree(match, pitches, tx));
    const isBooked = hasTime && canPlay(homeTeamId) && canPlay(awayTeamId);
    await repo.updateMatch(match.id, { homeTeamId, awayTeamId, holdsTime: hasTime && !isBooked }, tx);
    if (!isBooked) continue;
    const teams = { homeTeamId, awayTeamId };
    toBook.push({ tournamentMatchId, pitchId, startAt, endAt, ...teams, hostId, pitchOwnerId, format, durationMinutes });
  }
  return bookingsService.bookTournamentMatches(toBook, now, tx);
}

/** Sends Teams on to the next round, now that the scores are what they are. */
export async function updateKnockout(
  tournamentId: string,
  locks: TournamentLocks,
  changedBy: string,
  tx: RepositoryContext,
): Promise<NewMatch[]> {
  const now = new Date(); // kick-off can pass while waiting for the locks
  const tournament = (await repo.findTournamentById(tournamentId, tx))!;
  // A cancelled tournament still takes the scores of the matches played, and nobody goes on.
  if (tournament.status !== "DRAWN") return [];
  const pairings = findNewPairings(tournament.matches, tournament.drawSeed!, now);
  return savePairings(tournament, pairings, locks, changedBy, now, tx);
}
