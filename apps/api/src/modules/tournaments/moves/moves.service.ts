import {
  TOURNAMENT_MOVE_NOTICE_HOURS,
  type MoveTournamentMatchPayload,
  type Tournament,
} from "@footconnect/shared";
import type { RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as bookingsService from "../../bookings/bookings.service";
import * as matchesService from "../../matches/matches.service";
import * as entriesRepo from "../entries/entries.repository";
import { correctedBy, lockTeamsAndPitches, saveChanges, updateMatches } from "../pairings";
import { addMinutes, findScheduleProblem, haveDaysInCommon } from "../schedule";
import { updateMatch, type TournamentRecord } from "../tournaments.repository";
import {
  assertAfterEntriesClose,
  assertFree,
  assertHost,
  assertOwner,
  checkAgainstCalendar,
  cityOf,
  requireTournament,
  runTournamentCommand,
  toTournament,
} from "../tournaments.service";

type MatchRecord = TournamentRecord["matches"][number];

const refuse = (message: string) => new HttpError(422, message, "CONDITIONS_VIOLATION");
const conflict = (message: string) => new HttpError(409, message, "CONFLICT");

/**
 * Gives a match another time or Pitch until it kicks off. Its Booking moves with it, so nobody has
 * to answer again, and the old time is free. It is also how a match gets a time again after losing
 * its own (ADR 0013).
 */
export async function moveMatch(
  userId: string,
  tournamentId: string,
  tournamentMatchId: string,
  input: MoveTournamentMatchPayload,
  key: string,
  now: Date = new Date(),
): Promise<Tournament> {
  let toQueue: matchesService.NewMatch[] = [];
  await runTournamentCommand(
    { actorId: userId, tournamentId, name: "move", key, input: { tournamentMatchId, ...input }, now },
    "Tournament",
    async (tournament, tx) => {
      assertHost(tournament, userId);
      const match = tournament.matches.find(({ id }) => id === tournamentMatchId);
      if (!match) throw new HttpError(404, "Match not found", "NOT_FOUND");
      if (tournament.status === "CANCELLED") throw conflict("This tournament is cancelled");
      if (match.homeScore !== null) throw conflict("This match has a score");
      toQueue = await moveLocked(tournament, match, input, userId, tx);
      return tournamentId;
    },
  );
  await matchesService.queueMatchJobs(toQueue);
  return toTournament(await requireTournament(tournamentId));
}

/** Returns the matches whose jobs to queue. */
async function moveLocked(
  tournament: TournamentRecord,
  match: MatchRecord,
  { pitchId, startAt: start, reason, acceptWarnings }: MoveTournamentMatchPayload,
  userId: string,
  tx: RepositoryContext,
): Promise<matchesService.NewMatch[]> {
  const startAt = new Date(start);
  const time = { pitchId, startAt, endAt: addMinutes(startAt, tournament.durationMinutes) };
  const teamIds = await entriesRepo.findAcceptedTeamIds(tournament.id, tx);
  // Alone, so that nothing else gives one of these Teams a match, or other dates, after the checks.
  const locks = await lockTeamsAndPitches(teamIds, tournament, tx, { otherPitchIds: [pitchId], alone: true });
  const now = new Date(); // kick-off can pass while waiting for the locks

  const booked = (await bookingsService.getTournamentBookings([match.id], tx)).get(match.id);
  // It can't have when its Teams were only known after its time.
  const hasKickedOff = booked && match.startAt <= now && booked.bookedAt <= match.startAt;
  if (hasKickedOff) throw conflict("This match has kicked off");
  if (startAt <= now) throw refuse("Choose a time that hasn't passed");
  if (tournament.status === "OPEN") assertAfterEntriesClose([time], tournament.closesAt);
  const [pitch] = locks.pitches.filter(({ id }) => id === pitchId);
  assertOwner([pitch!], userId);
  if (cityOf([pitch!]) !== tournament.city) throw refuse("This Pitch isn't in the tournament's City");

  const moved = { ...match, ...time };
  const schedule = tournament.matches.filter((other) => !other.walkover).map((other) => (other === match ? moved : other));
  const problem = findScheduleProblem(schedule);
  if (problem) throw refuse(problem);
  await assertTeamsFree(tournament, schedule, moved, teamIds, booked?.matchId, tx);
  const ownIds = [match.id, ...(booked ? [booked.bookingId] : [])];
  assertFree(await checkAgainstCalendar([pitch!], [moved], { exceptIds: ownIds, tx }), acceptWarnings);

  const notice = { moveReason: reason, shortNotice: startAt < addMinutes(now, TOURNAMENT_MOVE_NOTICE_HOURS * 60) };
  await updateMatch(match.id, { ...time, ...notice }, tx);
  if (booked) return [await bookingsService.moveTournamentBooking(booked, time, tx)];

  // Without a Booking, it holds the new time itself, or is booked now if both Teams are known.
  const { homeTeamId, awayTeamId } = match;
  const change = { match: { ...moved, holdsTime: true }, homeTeamId, awayTeamId, isPlayed: true, walkover: null };
  const scheduled = await saveChanges(tournament, [change], locks.pitches, now, tx);
  // Lets the time go again if one of its Teams can't come.
  return [...scheduled, ...(await updateMatches(tournament.id, locks, correctedBy(userId), tx))];
}

/** Neither Team can have another match then, and no Team can end up in two tournaments at once. */
async function assertTeamsFree(
  tournament: TournamentRecord,
  schedule: MatchRecord[],
  { startAt, endAt, homeTeam, awayTeam }: MatchRecord,
  teamIds: string[],
  matchId: string | undefined,
  tx: RepositoryContext,
): Promise<void> {
  for (const team of [homeTeam, awayTeam]) {
    if (team && (await matchesService.hasMatchBetween(team.id, { startAt, endAt, exceptMatchId: matchId }, tx))) {
      throw conflict(`${team.name} has another match at this time`);
    }
  }
  const others = await entriesRepo.findOtherTournamentsOfTeams({ teamIds, tournamentId: tournament.id }, tx);
  const overlapping = others.find((other) => haveDaysInCommon(schedule, other.matches));
  if (overlapping) throw conflict(`A Team is also in ${overlapping.name}, which would have dates in common`);
}
