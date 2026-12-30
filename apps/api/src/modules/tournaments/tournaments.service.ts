import {
  cityAt,
  TOURNAMENT_ENTRIES_CLOSE_HOURS,
  type CancelTournamentInput,
  type CheckTournamentScheduleInput,
  type City,
  type PitchDetail,
  type ProposeTournamentScheduleInput,
  type PublishTournamentPayload,
  type Tournament,
  type TournamentPlaces,
  type TournamentSchedule,
  type TournamentWarning,
} from "@footconnect/shared";
import { addDays, dayOf, startOfDay } from "../../lib/algiers-day";
import { runOnce } from "../../lib/idempotency";
import { logLifecycleTransition } from "../../lib/observability";
import { withTransaction, type RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import * as bookingsService from "../bookings/bookings.service";
import * as pitchesService from "../pitches/pitches.service";
import { addMinutes, findScheduleProblem, proposeSchedule, type ScheduledMatch } from "./schedule";
import { matchesFor } from "./tournament-matches";
import * as repo from "./tournaments.repository";

export { findHeldTimes } from "./tournaments.repository";

const refuse = (message: string, details?: TournamentSchedule) =>
  new HttpError(422, message, "CONDITIONS_VIOLATION", details);

function toTournament({ matches, ...record }: repo.TournamentRecord): Tournament {
  return {
    ...record,
    places: record.places as TournamentPlaces,
    currency: record.currency as "DZD",
    closesAt: record.closesAt.toISOString(),
    cancelledAt: record.cancelledAt?.toISOString() ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    matches: matches.map(({ tournamentId: _tournamentId, holdsTime: _holdsTime, startAt, endAt, ...match }) => ({
      ...match,
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
    })),
  };
}

async function requireTournament(id: string, tx?: RepositoryContext): Promise<repo.TournamentRecord> {
  const record = await repo.findTournamentById(id, tx);
  if (!record) throw new HttpError(404, "Tournament not found", "NOT_FOUND");
  return record;
}

function assertHost({ hostId }: repo.TournamentRecord, userId: string): void {
  if (hostId !== userId) throw new HttpError(403, "Only its Host can manage a tournament", "FORBIDDEN");
}

function assertOwner(pitches: PitchDetail[], userId: string): void {
  if (pitches.some((pitch) => pitch.ownerId !== userId)) {
    throw new HttpError(403, "Only the Pitch Owner can host a tournament on a Pitch", "FORBIDDEN");
  }
}

/** The one City of the Pitches, which is the tournament's. Refuses Pitches of two Cities. */
function cityOf(pitches: PitchDetail[]): City {
  const cities = new Set(pitches.map(cityAt));
  if (cities.size > 1) throw refuse("A tournament's Pitches must all be in the same City");
  const [city] = cities;
  if (!city) throw refuse("This Pitch isn't in a City FootConnect knows");
  return city;
}

function firstPossibleStart(closesAt: string, now: Date): Date {
  if (new Date(closesAt) <= now) throw refuse("Entries can't close in the past");
  return addMinutes(new Date(closesAt), TOURNAMENT_ENTRIES_CLOSE_HOURS * 60);
}

/** The matches at the Host's times. Refuses what can't be a tournament, whatever is on the calendar. */
function scheduleOf(
  { places, durationMinutes, closesAt, matches }: CheckTournamentScheduleInput,
  now: Date,
): ScheduledMatch[] {
  const earliest = firstPossibleStart(closesAt, now);
  const times = new Map(matches.map((match) => [match.number, match]));
  const scheduled = matchesFor(places).map((match) => {
    const { pitchId, startAt } = times.get(match.number)!;
    return { ...match, pitchId, startAt: new Date(startAt), endAt: addMinutes(new Date(startAt), durationMinutes) };
  });
  if (scheduled.some((match) => match.startAt < earliest)) {
    throw refuse(`Entries close at least ${TOURNAMENT_ENTRIES_CLOSE_HOURS} hours before the first match`);
  }
  const problem = findScheduleProblem(scheduled);
  if (problem) throw refuse(problem);
  return scheduled;
}

type Calendars = Map<string, bookingsService.TakenTime[]>;

async function readCalendars(
  pitches: PitchDetail[],
  from: Date,
  to: Date,
  tx?: RepositoryContext,
): Promise<Calendars> {
  const calendars: Calendars = new Map();
  for (const pitch of pitches) {
    calendars.set(pitch.id, await bookingsService.readCalendar(pitch, from, to, { tx }));
  }
  return calendars;
}

/** Every match with what already has its time, or else what the Host should know before they take it. */
function findObstacles(pitches: PitchDetail[], calendars: Calendars, scheduled: ScheduledMatch[]): TournamentSchedule {
  const matches = scheduled.map((match) => {
    const { startAt, endAt, pitchId } = match;
    const pitch = pitches.find((p) => p.id === pitchId)!;
    // Its own matches never overlap by now, but one can start inside the Buffer after another.
    const own = scheduled
      .filter((other) => other !== match && other.pitchId === pitchId)
      .map((other) => ({ ...other, id: String(other.number), kind: "TOURNAMENT_MATCH" as const }));
    const { clashes, ...found } = bookingsService.findObstacles(
      pitch,
      [...calendars.get(pitchId)!, ...own],
      startAt,
      endAt,
    );
    const warnings: TournamentWarning[] = [...found.warnings];
    if (clashes.length === 0 && endAt > startOfDay(addDays(dayOf(startAt), 1))) warnings.push("ACROSS_MIDNIGHT");
    return { ...match, startAt: startAt.toISOString(), endAt: endAt.toISOString(), clashes, warnings };
  });
  return { matches: matches.sort((a, b) => a.number - b.number) };
}

/** Only the caller that holds the Pitches' locks can rely on it (ADR 0011). */
async function checkAgainstCalendar(
  pitches: PitchDetail[],
  scheduled: ScheduledMatch[],
  tx?: RepositoryContext,
): Promise<TournamentSchedule> {
  const starts = scheduled.map((match) => match.startAt.getTime());
  const ends = scheduled.map((match) => match.endAt.getTime());
  const calendars = await readCalendars(pitches, new Date(Math.min(...starts)), new Date(Math.max(...ends)), tx);
  return findObstacles(pitches, calendars, scheduled);
}

const pitchIdsOf = (matches: { pitchId: string }[]) => [...new Set(matches.map((match) => match.pitchId))];
const getPitches = (ids: string[]) => Promise.all([...new Set(ids)].map((id) => pitchesService.getPitch(id)));

/** A time for every match around what is on the calendar. It can be outside Operating Hours, because the Host chose the hours. */
export async function proposeTournamentSchedule(
  ownerId: string,
  input: ProposeTournamentScheduleInput,
  now: Date = new Date(),
): Promise<TournamentSchedule> {
  const notBefore = firstPossibleStart(input.closesAt, now);
  const pitches = await getPitches(input.pitchIds);
  assertOwner(pitches, ownerId);
  cityOf(pitches);

  const days = [...input.days].sort();
  const calendars = await readCalendars(pitches, startOfDay(days[0]!), startOfDay(addDays(days.at(-1)!, 2)));
  const scheduled = proposeSchedule({
    ...input,
    pitches,
    notBefore,
    isFree: (pitchId, startAt, endAt) => {
      const pitch = pitches.find((p) => p.id === pitchId)!;
      const { clashes, warnings } = bookingsService.findObstacles(pitch, calendars.get(pitchId)!, startAt, endAt);
      return clashes.length === 0 && !warnings.includes("INSIDE_BUFFER");
    },
  });
  const total = matchesFor(input.places).length;
  if (scheduled.length < total) {
    throw refuse(
      `Only ${scheduled.length} of the ${total} matches fit in these days and hours. Add days, hours or Pitches`,
    );
  }
  return findObstacles(pitches, calendars, scheduled);
}

export async function checkTournamentSchedule(
  ownerId: string,
  input: CheckTournamentScheduleInput,
  now: Date = new Date(),
): Promise<TournamentSchedule> {
  const pitches = await getPitches(pitchIdsOf(input.matches));
  assertOwner(pitches, ownerId);
  cityOf(pitches);
  return checkAgainstCalendar(pitches, scheduleOf(input, now));
}

function logTransition(actorId: string, record: repo.TournamentRecord, transition: string): void {
  logLifecycleTransition({
    actorId,
    transition: `tournament.${transition}`,
    nextState: record.status,
    metadata: { tournamentId: record.id },
  });
}

/** Opens it for entries and holds the time of every match, the knockout included. */
export async function publishTournament(
  ownerId: string,
  input: PublishTournamentPayload,
  key: string,
  now: Date = new Date(),
): Promise<Tournament> {
  const { record, isNew } = await withTransaction(async (tx) => {
    // Before anything reads their calendars (ADR 0011).
    const pitches = await pitchesService.lockPitches(pitchIdsOf(input.matches), tx);
    assertOwner(pitches, ownerId);
    const city = cityOf(pitches);
    const publish = async () => {
      const { matches: _times, acceptWarnings, note, closesAt, ...terms } = input;
      const scheduled = scheduleOf(input, now);
      const schedule = await checkAgainstCalendar(pitches, scheduled, tx);
      if (schedule.matches.some((match) => match.clashes.length > 0)) {
        throw new HttpError(409, "Something already has some of these times", "INVENTORY_CONFLICT", schedule);
      }
      if (!acceptWarnings && schedule.matches.some((match) => match.warnings.length > 0)) {
        throw refuse("Some matches are outside Operating Hours, across midnight or inside a Buffer", schedule);
      }
      return repo.createTournament(
        { ...terms, hostId: ownerId, pitchOwnerId: ownerId, city, note: note || null, closesAt: new Date(closesAt) },
        scheduled,
        tx,
      );
    };
    const { id, isNew } = await runOnce(
      { actorId: ownerId, scope: "tournaments.publish", key, input, resourceType: "Tournament", responseStatus: 201, now },
      publish,
      tx,
    );
    return { record: await requireTournament(id, tx), isNew };
  });
  if (isNew) logTransition(ownerId, record, "publish");
  return toTournament(record);
}

export async function getTournament(userId: string, id: string): Promise<Tournament> {
  const record = await requireTournament(id);
  assertHost(record, userId);
  return toTournament(record);
}

/** Frees every time it holds. Cancelling it again changes nothing. */
export async function cancelTournament(
  userId: string,
  id: string,
  { reason }: CancelTournamentInput,
  key: string,
  now: Date = new Date(),
): Promise<Tournament> {
  const { record, isNew } = await withTransaction(async (tx) => {
    await repo.lockTournamentById(id, tx);
    const current = await requireTournament(id, tx);
    assertHost(current, userId);
    const cancel = async () => {
      if (current.status === "OPEN") {
        await repo.cancelTournament(id, { cancelledAt: now, cancellationReason: reason }, tx);
      }
      return id;
    };
    const { isNew } = await runOnce(
      {
        actorId: userId,
        scope: "tournaments.cancel",
        key,
        input: { id, reason },
        resourceType: "Tournament",
        responseStatus: 200,
        now,
      },
      cancel,
      tx,
    );
    return { record: await requireTournament(id, tx), isNew };
  });
  if (isNew) logTransition(userId, record, "cancel");
  return toTournament(record);
}
