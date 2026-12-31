import type { PitchDetail } from "@footconnect/shared";
import type { RepositoryContext } from "../../lib/transaction";
import * as bookingsService from "../bookings/bookings.service";
import * as matchesService from "../matches/matches.service";
import * as pitchesService from "../pitches/pitches.service";
import * as teamsService from "../teams/teams.service";
import * as entriesRepo from "./entries/entries.repository";
import { findChanges, isStillIn, type MatchChange } from "./knockout";
import * as repo from "./tournaments.repository";

type MatchRecord = repo.TournamentRecord["matches"][number];
/** Why the Booking of a match that changes is cancelled, and by whom. */
export type Cancellation = Parameters<typeof bookingsService.cancelTournamentBookings>[1];

/** What `lockTeamsAndPitches` locked. */
export interface TournamentLocks {
  /** Without those archived since. */
  activeTeamIds: Set<string>;
  pitches: PitchDetail[];
}

/** The Teams its matches have so far. */
export const teamIdsOf = ({ matches }: repo.TournamentRecord): string[] => [
  ...new Set(matches.flatMap(({ homeTeamId, awayTeamId }) => [homeTeamId, awayTeamId]).filter((id) => id !== null)),
];

/**
 * Locks a tournament's Teams, then its Pitches (ADR 0011). Call it with the tournament locked, and
 * before a match of it is: an account deletion takes the Team first too. `otherPitchIds` are
 * locked with its own. `alone`, nobody else holds the Teams, not even to read their calendar.
 */
export async function lockTeamsAndPitches(
  teamIds: string[],
  { matches }: repo.TournamentRecord,
  tx: RepositoryContext,
  { otherPitchIds = [], alone = false }: { otherPitchIds?: string[]; alone?: boolean } = {},
): Promise<TournamentLocks> {
  const teams = await teamsService.lockTeams(teamIds, tx, { alone });
  const pitchIds = new Set([...matches.map((match) => match.pitchId), ...otherPitchIds]);
  const pitches = await pitchesService.lockPitches([...pitchIds], tx);
  return { activeTeamIds: new Set(teams.filter((team) => team.status === "ACTIVE").map((team) => team.id)), pitches };
}

async function isFree(
  { pitchId, startAt, endAt }: MatchRecord,
  pitches: PitchDetail[],
  tx: RepositoryContext,
): Promise<boolean> {
  const pitch = pitches.find(({ id }) => id === pitchId)!;
  const calendar = await bookingsService.readCalendar(pitch, startAt, endAt, { tx });
  return bookingsService.findObstacles(pitch, calendar, startAt, endAt).clashes.length === 0;
}

type Change = Pick<MatchChange, "homeTeamId" | "awayTeamId" | "isPlayed" | "walkover"> & { match: MatchRecord };

/**
 * Saves what matches without a Booking become. One whose two Teams are known gets its confirmed
 * Booking and its match, and the Booking takes over the time (ADR 0013). One that won't be played
 * gives its time back. The caller queues the jobs of the matches returned once it has committed.
 */
export async function saveChanges(
  { hostId, pitchOwnerId, format, durationMinutes }: repo.TournamentRecord,
  changes: Change[],
  pitches: PitchDetail[],
  now: Date,
  tx: RepositoryContext,
): Promise<matchesService.NewMatch[]> {
  const toBook: bookingsService.TournamentMatchToBook[] = [];
  for (const { match, homeTeamId, awayTeamId, isPlayed, walkover } of changes) {
    const { id: tournamentMatchId, pitchId, startAt, endAt } = match;
    // It let go of its time if its Booking was cancelled before. Something else can have taken it since.
    const hasTime = isPlayed && (match.holdsTime || (await isFree(match, pitches, tx)));
    const teams = homeTeamId !== null && awayTeamId !== null ? { homeTeamId, awayTeamId } : null;
    const isBooked = hasTime && teams !== null;
    const score = walkover ?? { homeScore: null, awayScore: null };
    await repo.updateMatch(
      match.id,
      { homeTeamId, awayTeamId, holdsTime: hasTime && !isBooked, ...score, walkover: walkover !== null },
      tx,
    );
    if (!isBooked) continue;
    toBook.push({ tournamentMatchId, pitchId, startAt, endAt, ...teams, hostId, pitchOwnerId, format, durationMinutes });
  }
  return bookingsService.bookTournamentMatches(toBook, now, tx);
}

/** The same, and asks every Player of the matches it books "Are you in?". */
export async function saveChangesAndAsk(
  tournament: repo.TournamentRecord,
  changes: Change[],
  pitches: PitchDetail[],
  now: Date,
  tx: RepositoryContext,
): Promise<matchesService.NewMatch[]> {
  const scheduled = await saveChanges(tournament, changes, pitches, now, tx);
  await matchesService.announceMatches(scheduled.map((match) => match.id), tx);
  return scheduled;
}

export const correctedBy = (userId: string): Cancellation => ({
  cancelledByUserId: userId,
  responsibleTeamId: null,
  reason: "A corrected score changed who plays this match",
});

/** Its matches, and whether a Booking holds each now. */
export async function getScheduledMatches({ matches }: repo.TournamentRecord, tx: RepositoryContext) {
  const bookings = await bookingsService.getTournamentBookings(matches.map((match) => match.id), tx);
  return matches.map((match) => ({ ...match, isBooked: bookings.has(match.id) }));
}

/**
 * Brings a drawn tournament up to date once a score, or who is still in it, has changed: sends
 * Teams on to the next round, and awards a Walkover wherever a Team has gone. An archived Team has
 * gone too, and withdraws here if it hasn't yet.
 */
export async function updateMatches(
  tournamentId: string,
  { activeTeamIds, pitches }: TournamentLocks,
  cancellation: Cancellation,
  tx: RepositoryContext,
): Promise<matchesService.NewMatch[]> {
  const now = new Date(); // kick-off can pass while waiting for the locks
  const tournament = (await repo.findTournamentById(tournamentId, tx))!;
  // A cancelled tournament still takes the scores of the matches played, and nobody goes on.
  if (tournament.status !== "DRAWN") return [];

  const matches = await getScheduledMatches(tournament, tx);
  const accepted = await entriesRepo.findAcceptedTeamIds(tournamentId, tx);
  const playing = new Set(accepted.filter((teamId) => activeTeamIds.has(teamId)));
  for (const teamId of accepted.filter((id) => !playing.has(id)).sort()) {
    if (!isStillIn(matches, teamId, now)) continue; // out already, so it leaves nothing
    await entriesRepo.withdrawTeam(tournamentId, teamId, tx);
    await bookingsService.recomputeTeamReliability(teamId, tx);
  }
  const goneTeamIds = new Set(teamIdsOf(tournament).filter((teamId) => !playing.has(teamId)));
  const changes = findChanges(matches, { seed: tournament.drawSeed!, goneTeamIds, now });
  const freed = await bookingsService.cancelTournamentBookings(
    changes.map(({ match }) => match.id),
    cancellation,
    now,
    tx,
  );
  const withTheirTime = changes.map(({ match, ...change }) => ({
    ...change,
    match: { ...match, holdsTime: match.holdsTime || freed.has(match.id) },
  }));
  return saveChangesAndAsk(tournament, withTheirTime, pitches, now, tx);
}
