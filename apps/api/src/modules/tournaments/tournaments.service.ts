import { randomUUID } from "node:crypto";
import {
  cityAt,
  isEverUpTo,
  TOURNAMENT_ENTRIES_CLOSE_HOURS,
  TOURNAMENT_MIN_TEAMS,
  tournamentActions,
  type CancelTournamentInput,
  type CheckTournamentScheduleInput,
  type City,
  type HostedTournament,
  type Insights,
  type MatchTournament,
  type OfflinePaymentStatus,
  type PitchDetail,
  type ProposeTournamentScheduleInput,
  type PublishTournamentPayload,
  type Tournament,
  type TournamentAction,
  type TournamentEntryState,
  type TournamentMatch,
  type TournamentPlaces,
  type TournamentPrice,
  type TournamentSchedule,
  type TournamentTeam,
  type TournamentWarning,
  type UpdateTournamentInput,
  type UpdateTournamentPricePaymentInput,
} from "@footconnect/shared";
import { addDays, dayOf, startOfDay } from "../../lib/algiers-day";
import { runOnce } from "../../lib/idempotency";
import { logLifecycleTransition } from "../../lib/observability";
import { withTransaction, type RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import * as bookingsService from "../bookings/bookings.service";
import * as matchesService from "../matches/matches.service";
import * as pitchesService from "../pitches/pitches.service";
import * as teamsService from "../teams/teams.service";
import * as usersService from "../users/users.service";
import { drawGroups } from "./draw";
import * as entriesRepo from "./entries/entries.repository";
import { shootoutOf, winnerOf } from "./knockout";
import { lockTeamsAndPitches, saveChanges, teamIdsOf } from "./pairings";
import { addMinutes, findScheduleProblem, proposeSchedule, type ScheduledMatch } from "./schedule";
import { groupTable } from "./standings";
import { declineUnanswered, queueTournamentDeadlines } from "./tournament-deadlines";
import { announceCancellation, announceDraw, announceEntry, announceOpening } from "./tournament-messages";
import { groupNames, matchesFor } from "./tournament-matches";
import * as repo from "./tournaments.repository";

export { checkScore, correctNoShow, getShootout, lockForCorrection, saveScore } from "./scores/scores.service";
export { countLateWithdrawals } from "./entries/entries.repository";
export {
  closeEntries,
  drawOverdueTournament,
  getActiveDrawDeadlines,
  getActiveEntryClosings,
  getActiveWithdrawals,
  queueWithdrawals,
  withdrawArchivedTeam,
} from "./tournament-deadlines";
export {
  expireProposal,
  getActiveAnswerDeadlines,
  getActiveAnswerReminders,
  sendAnswerReminder,
} from "./proposals/proposals.service";
export { handOverTournaments, lockTournamentsOfHost } from "./host-change";
export { drawnKey } from "./tournament-messages";
export { findHeldTimes } from "./tournaments.repository";

const refuse = (message: string, details?: TournamentSchedule) =>
  new HttpError(422, message, "CONDITIONS_VIOLATION", details);

function toMatchScore(match: repo.TournamentRecord["matches"][number]): TournamentMatch["score"] {
  const { homeScore, awayScore, walkover } = match;
  if (homeScore === null || awayScore === null) return null;
  return { homeScore, awayScore, shootout: shootoutOf(match), walkover };
}

/** The table of each group, and who won the final. Both follow from the scores, so nothing stores them. */
function toStandings({
  places,
  matches,
  drawSeed,
  status,
}: repo.TournamentRecord): Pick<Tournament, "groups" | "winner"> {
  if (!drawSeed) return { groups: [], winner: null };
  const teams = new Map<string, TournamentTeam>(
    matches.flatMap(({ homeTeam, awayTeam }) => [homeTeam, awayTeam].flatMap((team) => (team ? [[team.id, team]] : []))),
  );
  const groups = groupNames(places as TournamentPlaces).map((group) => ({
    group,
    standings: groupTable(matches.filter((match) => match.group === group), drawSeed).map(({ teamId, ...row }) => ({
      team: teams.get(teamId)!,
      ...row,
    })),
  }));
  const winnerId = status === "CANCELLED" ? null : winnerOf(matches.find((match) => match.stage === "FINAL")!);
  return { groups, winner: winnerId ? teams.get(winnerId)! : null };
}

/** Its Teams being only known after its time is not a kick-off: it can still have another time. */
export const hasKickedOff = ({ startAt }: { startAt: Date }, booking: { bookedAt: Date } | undefined, now: Date) =>
  booking !== undefined && startAt <= now && booking.bookedAt <= startAt;

const isHostOrPitchOwner = ({ hostId, pitchOwnerId }: repo.TournamentRecord, userId: string) =>
  userId === hostId || userId === pitchOwnerId;

const toPrice = ({
  priceAmountMinor,
  pricePaymentStatus,
}: Pick<repo.TournamentRecord, "priceAmountMinor" | "pricePaymentStatus">): TournamentPrice | null =>
  priceAmountMinor === null ? null : { amountMinor: priceAmountMinor, paymentStatus: pricePaymentStatus };

/** As this person sees it: the Price is between the Host and the Pitch Owner. */
export async function toTournament(tournament: repo.TournamentRecord, viewerId: string): Promise<Tournament> {
  const { matches, ...record } = tournament;
  const now = new Date();
  const bookings = await bookingsService.getTournamentBookings(matches.map((match) => match.id));
  const scoreRequests = await matchesService.getScoreRequests([...bookings.values()].map((booking) => booking.matchId));
  return {
    // By name, because the message the Host wrote with the proposal is for the Pitch Owner only.
    id: record.id,
    hostId: record.hostId,
    pitchOwnerId: record.pitchOwnerId,
    host: record.host,
    price: isHostOrPitchOwner(tournament, viewerId) ? toPrice(record) : null,
    city: record.city,
    name: record.name,
    format: record.format,
    durationMinutes: record.durationMinutes,
    places: record.places as TournamentPlaces,
    entryFeeAmountMinor: record.entryFeeAmountMinor,
    currency: record.currency as "DZD",
    prize: record.prize,
    note: record.note,
    status: record.status,
    cancellationReason: record.cancellationReason,
    closesAt: record.closesAt.toISOString(),
    cancelledAt: record.cancelledAt?.toISOString() ?? null,
    drawnAt: record.drawnAt?.toISOString() ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    matches: matches.map((match) => {
      const { id, number, stage, group, home, away, pitchId, homeTeam, awayTeam } = match;
      const booking = bookings.get(id);
      const score = toMatchScore(match);
      const request = booking && score === null ? scoreRequests.get(booking.matchId) : undefined;
      return {
        id,
        number,
        stage,
        group,
        home,
        away,
        pitchId,
        startAt: match.startAt.toISOString(),
        endAt: match.endAt.toISOString(),
        homeTeam,
        awayTeam,
        bookingId: booking?.bookingId ?? null,
        matchId: booking?.matchId ?? null,
        hasTime: match.holdsTime || booking !== undefined,
        canMove: record.status !== "CANCELLED" && score === null && !hasKickedOff(match, booking, now) && !request?.isAnswered,
        score,
        missingScore: request?.missingScore ?? null,
      };
    }),
    ...toStandings(tournament),
  };
}

export async function requireTournament(id: string, tx?: RepositoryContext): Promise<repo.TournamentRecord> {
  const record = await repo.findTournamentById(id, tx);
  if (!record) throw new HttpError(404, "Tournament not found", "NOT_FOUND");
  return record;
}

/** What a match shows of its tournament, by tournament match. */
export async function getMatchTournaments(
  tournamentMatchIds: string[],
  tx?: RepositoryContext,
): Promise<Map<string, MatchTournament>> {
  if (tournamentMatchIds.length === 0) return new Map();
  const matches = await repo.findMatchTournaments(tournamentMatchIds, tx);
  return new Map(matches.map(({ id, stage, group, tournament }) => [id, { ...tournament, stage, group }]));
}

/** What there is to say about a tournament a Team can ask to enter, or null once none can. */
export async function getOpening(id: string, now: Date) {
  const { hostId, name, city, format, status, closesAt, matches } = await requireTournament(id);
  if (status !== "OPEN" || closesAt <= now) return null;
  const startAt = new Date(Math.min(...matches.map((match) => match.startAt.getTime())));
  return { hostId, name, city, format, startAt: startAt.toISOString(), closesAt: closesAt.toISOString() };
}

/** The tournament of a match, and the number of each of its matches, which say which comes first. */
export async function getMatchNumbers(
  tournamentMatchId: string,
  tx: RepositoryContext,
): Promise<{ tournamentId: string; numbers: Map<string, number> }> {
  const { tournamentId } = (await repo.findMatchById(tournamentMatchId, tx))!;
  return { tournamentId, numbers: await repo.findMatchNumbers(tournamentId, tx) };
}

const forbidden = (message: string) => new HttpError(403, message, "FORBIDDEN");

export function assertHostOrPitchOwner(tournament: repo.TournamentRecord, userId: string): void {
  if (!isHostOrPitchOwner(tournament, userId)) {
    throw forbidden("Only its Host and the Pitch Owner can see this");
  }
}

/** Refuses what is never up to this person. A command that repeats itself stops here, and changes nothing. */
export function assertUpTo(tournament: repo.TournamentRecord, userId: string, action: TournamentAction): void {
  if (isEverUpTo(tournament, userId, action)) return;
  const isUpToHost = isEverUpTo(tournament, tournament.hostId, action);
  throw forbidden(`Only ${isUpToHost ? "its Host" : "the Pitch Owner"} can do this`);
}

const NOT_NOW: Readonly<Record<repo.TournamentRecord["status"], string>> = {
  OPEN: "Before the draw, only its Host can do this",
  DRAWN: "After the draw, only the Pitch Owner can do this",
  CANCELLED: "This tournament is cancelled",
};

/** Refuses what isn't up to this person in the state the tournament is in. */
export function assertUpToNow(tournament: repo.TournamentRecord, userId: string, action: TournamentAction): void {
  assertUpTo(tournament, userId, action);
  if (tournamentActions(tournament, userId).has(action)) return;
  throw new HttpError(409, NOT_NOW[tournament.status], "CONFLICT");
}

export function assertOwner(pitches: PitchDetail[], userId: string): void {
  if (pitches.some((pitch) => pitch.ownerId !== userId)) {
    throw new HttpError(403, "Only the Pitch Owner can host a tournament on a Pitch", "FORBIDDEN");
  }
}

/** The one City of the Pitches, which is the tournament's. Refuses Pitches of two Cities. */
export function cityOf(pitches: PitchDetail[]): City {
  const cities = new Set(pitches.map(cityAt));
  if (cities.size > 1) throw refuse("A tournament's Pitches must all be in the same City");
  const [city] = cities;
  if (!city) throw refuse("This Pitch isn't in a City FootConnect knows");
  return city;
}

const CLOSES_TOO_LATE = `Entries close at least ${TOURNAMENT_ENTRIES_CLOSE_HOURS} hours before the first match`;

/** The first moment a match can start after entries close. */
export const earliestStart = (closesAt: Date) => addMinutes(closesAt, TOURNAMENT_ENTRIES_CLOSE_HOURS * 60);

export function assertAfterEntriesClose(matches: { startAt: Date }[], closesAt: Date): void {
  if (matches.some((match) => match.startAt < earliestStart(closesAt))) throw refuse(CLOSES_TOO_LATE);
}

export function assertClosesLater(closesAt: Date, now: Date): void {
  if (closesAt <= now) throw refuse("Entries can't close in the past");
}

/** Every match at its time, given one for each. */
export function matchesAt({
  places,
  durationMinutes,
  matches,
}: Pick<CheckTournamentScheduleInput, "places" | "durationMinutes" | "matches">): ScheduledMatch[] {
  const times = new Map(matches.map((match) => [match.number, match]));
  return matchesFor(places).map((match) => {
    const { pitchId, startAt } = times.get(match.number)!;
    return { ...match, pitchId, startAt: new Date(startAt), endAt: addMinutes(new Date(startAt), durationMinutes) };
  });
}

/** Refuses what can't be a tournament, whatever is on the calendar. */
export function assertPlayable(scheduled: ScheduledMatch[]): void {
  const problem = findScheduleProblem(scheduled);
  if (problem) throw refuse(problem);
}

/** The matches at the Host's times, if they can be a tournament. */
function scheduleOf(input: CheckTournamentScheduleInput, now: Date): ScheduledMatch[] {
  assertClosesLater(new Date(input.closesAt), now);
  const scheduled = matchesAt(input);
  assertAfterEntriesClose(scheduled, new Date(input.closesAt));
  assertPlayable(scheduled);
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

/**
 * Only the caller that holds the Pitches' locks can rely on it (ADR 0011). `exceptIds` is what has
 * time on the calendar now and will let it go.
 */
export async function checkAgainstCalendar(
  pitches: PitchDetail[],
  scheduled: ScheduledMatch[],
  { exceptIds = [], tx }: { exceptIds?: string[]; tx?: RepositoryContext } = {},
): Promise<TournamentSchedule> {
  const starts = scheduled.map((match) => match.startAt.getTime());
  const ends = scheduled.map((match) => match.endAt.getTime());
  const calendars = await readCalendars(pitches, new Date(Math.min(...starts)), new Date(Math.max(...ends)), tx);
  for (const [id, taken] of calendars) calendars.set(id, taken.filter((time) => !exceptIds.includes(time.id)));
  return findObstacles(pitches, calendars, scheduled);
}

/** The Host can accept warnings, but never take a time that something else has. */
export function assertFree(schedule: TournamentSchedule, acceptWarnings: boolean): void {
  if (schedule.matches.some((match) => match.clashes.length > 0)) {
    throw new HttpError(409, "Something already has some of these times", "INVENTORY_CONFLICT", schedule);
  }
  if (!acceptWarnings && schedule.matches.some((match) => match.warnings.length > 0)) {
    throw refuse("Some matches are outside Operating Hours, across midnight or inside a Buffer", schedule);
  }
}

export const pitchIdsOf = (matches: { pitchId: string }[]) => [...new Set(matches.map((match) => match.pitchId))];
const getPitches = (ids: string[]) => Promise.all([...new Set(ids)].map((id) => pitchesService.getPitch(id)));

/** A time for every match around what is on the calendar. It can be outside Operating Hours, because the Host chose the hours. */
export async function proposeTournamentSchedule(
  ownerId: string,
  input: ProposeTournamentScheduleInput,
  now: Date = new Date(),
): Promise<TournamentSchedule> {
  assertClosesLater(new Date(input.closesAt), now);
  const pitches = await getPitches(input.pitchIds);
  assertOwner(pitches, ownerId);
  cityOf(pitches);

  const days = [...input.days].sort();
  const calendars = await readCalendars(pitches, startOfDay(days[0]!), startOfDay(addDays(days.at(-1)!, 2)));
  const scheduled = proposeSchedule({
    ...input,
    pitches,
    notBefore: earliestStart(new Date(input.closesAt)),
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

/** Without an actor, FootConnect did it. */
export function logTransition(actorId: string | undefined, record: repo.TournamentRecord, transition: string): void {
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
      assertFree(await checkAgainstCalendar(pitches, scheduled, { tx }), acceptWarnings);
      const id = await repo.createTournament(
        { ...terms, hostId: ownerId, pitchOwnerId: ownerId, city, note: note || null, closesAt: new Date(closesAt) },
        scheduled,
        tx,
      );
      await announceOpening(id, tx);
      return id;
    };
    const { id, isNew } = await runOnce(
      { actorId: ownerId, scope: "tournaments.publish", key, input, resourceType: "Tournament", responseStatus: 201, now },
      publish,
      tx,
    );
    return { record: await requireTournament(id, tx), isNew };
  });
  if (isNew) logTransition(ownerId, record, "publish");
  await queueTournamentDeadlines(record);
  return toTournament(record, ownerId);
}

export async function getTournament(userId: string, id: string): Promise<Tournament> {
  const record = await requireTournament(id);
  assertHostOrPitchOwner(record, userId);
  return toTournament(record, userId);
}

/** What every list shows of a tournament. */
export function toListed(tournament: {
  id: string;
  hostId: string;
  host: { displayName: string };
  name: string;
  format: HostedTournament["format"];
  durationMinutes: number;
  places: number;
  entryFeeAmountMinor: number;
  closesAt: Date;
  status: HostedTournament["status"];
  matches: { startAt: Date; endAt: Date }[];
  entries: { state: TournamentEntryState }[];
}): Omit<HostedTournament, "pitchOwnerId" | "price" | "waiting" | "paid" | "scoresToEnter"> {
  const { id, hostId, host, name, format, durationMinutes, places, entryFeeAmountMinor, closesAt, status, matches, entries } = tournament;
  return {
    id,
    hostId,
    host,
    name,
    format,
    durationMinutes,
    places: places as TournamentPlaces,
    entryFeeAmountMinor,
    closesAt: closesAt.toISOString(),
    status,
    startAt: new Date(Math.min(...matches.map((match) => match.startAt.getTime()))).toISOString(),
    endAt: new Date(Math.max(...matches.map((match) => match.endAt.getTime()))).toISOString(),
    accepted: entries.filter((entry) => entry.state === "ACCEPTED").length,
  };
}

/** For a Pitch Owner: the tournaments they host, and those of the Players they made an offer to. */
export async function listHostedTournaments(ownerId: string): Promise<HostedTournament[]> {
  const [tournaments, toScore] = await Promise.all([
    repo.findTournamentsOfPitchOwner(ownerId),
    matchesService.getTournamentMatchesToScore(ownerId),
  ]);
  const withoutScore = new Set(toScore);
  return tournaments.map((tournament) => ({
    ...toListed(tournament),
    pitchOwnerId: ownerId,
    price: toPrice(tournament),
    waiting: tournament.entries.filter((entry) => entry.state === "ASKED").length,
    paid: tournament.entries.filter((entry) => entry.paymentStatus === "PAID_AT_VENUE").length,
    scoresToEnter: tournament.matches.filter((match) => withoutScore.has(match.id)).length,
  }));
}

/**
 * What a Pitch Owner took and is still owed for tournaments, by the day of each one's first match:
 * the Price of a Player's tournament, and the Entry Fees of their own. A Price is owed until the
 * Pitch Owner waives it, also once the tournament is cancelled.
 */
export async function getIncome(
  ownerId: string,
  period: { from: Date; to: Date },
): Promise<NonNullable<Insights["tournaments"]>> {
  const income = { takenAmountMinor: 0, unpaidAmountMinor: 0, unpaidCount: 0 };
  const add = (amountMinor: number, paymentStatus: OfflinePaymentStatus, isOwed: boolean) => {
    if (amountMinor === 0) return;
    if (paymentStatus === "PAID_AT_VENUE") income.takenAmountMinor += amountMinor;
    if (paymentStatus !== "UNPAID" || !isOwed) return;
    income.unpaidAmountMinor += amountMinor;
    income.unpaidCount += 1;
  };
  for (const tournament of await repo.findPayments(ownerId, period)) {
    const { status, entryFeeAmountMinor, entries, priceAmountMinor, pricePaymentStatus } = tournament;
    if (priceAmountMinor !== null) {
      add(priceAmountMinor, pricePaymentStatus, true);
      continue;
    }
    for (const { state, paymentStatus } of entries) {
      add(entryFeeAmountMinor, paymentStatus, state === "ACCEPTED" && status !== "CANCELLED");
    }
  }
  return income;
}

export interface TournamentCommand {
  actorId: string;
  tournamentId: string;
  name: "cancel" | "draw" | "score" | "no-show" | "move" | "ask" | "accept" | "decline" | "withdraw" | "remove";
  key: string;
  /** What else the request asked for. The same key can't ask for something different. */
  input?: object;
  now: Date;
}

/**
 * Runs a command once per key, with the tournament locked: commands on one tournament follow each
 * other. `work` returns the id of what it changed.
 */
export function runTournamentCommand(
  { actorId, tournamentId, name, key, input, now }: TournamentCommand,
  resourceType: "Tournament" | "TournamentEntry",
  work: (tournament: repo.TournamentRecord, tx: RepositoryContext) => Promise<string>,
): Promise<{ id: string; isNew: boolean }> {
  return withTransaction(async (tx) => {
    await repo.lockTournamentById(tournamentId, tx);
    const tournament = await requireTournament(tournamentId, tx);
    return runOnce(
      {
        actorId,
        scope: `tournaments.${name}`,
        key,
        input: { id: tournamentId, ...input },
        resourceType,
        responseStatus: 200,
        now,
      },
      () => work(tournament, tx),
      tx,
    );
  });
}

/**
 * Frees every time it holds, and cancels its matches that haven't started. Cancelling it again
 * changes nothing.
 */
export async function cancelTournament(
  userId: string,
  id: string,
  { reason }: CancelTournamentInput,
  key: string,
  now: Date = new Date(),
): Promise<Tournament> {
  const { isNew } = await runTournamentCommand(
    { actorId: userId, tournamentId: id, name: "cancel", key, input: { reason }, now },
    "Tournament",
    async (current, tx) => {
      assertUpTo(current, userId, "cancel");
      if (current.status !== "CANCELLED") {
        assertUpToNow(current, userId, "cancel");
        await lockTeamsAndPitches(teamIdsOf(current), current, tx);
        const cancelledAt = new Date(); // kick-off can pass while waiting for the locks
        const toCome = current.matches.filter((match) => match.startAt > cancelledAt).map((match) => match.id);
        const toldUserIds = await announceCancellation(current, reason, tx, userId);
        const cancellation = { cancelledByUserId: userId, responsibleTeamId: null, reason, toldUserIds };
        await bookingsService.cancelTournamentBookings(toCome, cancellation, cancelledAt, tx);
        await repo.cancelTournament(id, { cancelledAt, cancellationReason: reason, cancelledByUserId: userId }, tx);
      }
      return id;
    },
  );
  const record = await requireTournament(id);
  if (isNew) logTransition(userId, record, "cancel");
  return toTournament(record, userId);
}

/** What the Host paid the Pitch Owner, which happens outside FootConnect. In any state, also once cancelled. */
export async function updatePricePayment(
  userId: string,
  id: string,
  { paymentStatus }: UpdateTournamentPricePaymentInput,
): Promise<Tournament> {
  const record = await withTransaction(async (tx) => {
    await repo.lockTournamentById(id, tx);
    const current = await requireTournament(id, tx);
    assertUpToNow(current, userId, "markPrice");
    if (current.priceAmountMinor === null) throw new HttpError(409, "This tournament has no Price", "CONFLICT");
    await repo.updateTournament(id, { pricePaymentStatus: paymentStatus }, tx);
    return requireTournament(id, tx);
  });
  return toTournament(record, userId);
}

/** What a Team agreed to when it was accepted, or paid. */
const LOCKED_TERMS = ["format", "entryFeeAmountMinor", "prize"] as const;

export async function updateTournament(
  userId: string,
  id: string,
  { note, closesAt: closesAtInput, ...input }: UpdateTournamentInput,
  now: Date = new Date(),
): Promise<Tournament> {
  let hasNewDate = false;
  const record = await withTransaction(async (tx) => {
    // An edit that waited for the Host's deletion must not write their words again.
    if (!(await usersService.lockUser(userId, tx))) throw new HttpError(401, "User no longer exists");
    await repo.lockTournamentById(id, tx);
    const current = await requireTournament(id, tx);
    assertUpToNow(current, userId, "edit");
    if (input.format !== undefined && input.format !== current.format && current.priceAmountMinor !== null) {
      throw new HttpError(409, "The Format can't change: the offer was made for it", "CONFLICT");
    }

    const changesTerms = LOCKED_TERMS.some((term) => input[term] !== undefined && input[term] !== current[term]);
    if (changesTerms && (await entriesRepo.hasAcceptedOrPaidEntry(id, tx))) {
      throw new HttpError(
        409,
        "The Format, Entry Fee and prize can't change once a Team has been accepted or has paid",
        "CONFLICT",
      );
    }
    const closesAt = closesAtInput === undefined ? current.closesAt : new Date(closesAtInput);
    if (closesAt.getTime() !== current.closesAt.getTime()) {
      if (current.status === "DRAWN") throw new HttpError(409, "The draw has been made", "CONFLICT");
      assertClosesLater(closesAt, now);
      assertAfterEntriesClose(current.matches, closesAt);
      for (const entry of await entriesRepo.reopenUnanswered(id, tx)) {
        await announceEntry(current, entry, "tournament.entry_reopened", now, tx);
      }
      hasNewDate = true;
    }
    await repo.updateTournament(id, { ...input, closesAt, note: note === undefined ? undefined : note || null }, tx);
    return requireTournament(id, tx);
  });
  if (hasNewDate) await queueTournamentDeadlines(record);
  return toTournament(record, userId);
}

/**
 * Puts the accepted Teams in groups, once, and books the group matches. A repeated draw returns the
 * first one. When the tournament is short, the matches of its empty places go, and their times are
 * free again.
 */
export async function drawTournament(
  userId: string,
  id: string,
  key: string,
  now: Date = new Date(),
): Promise<Tournament> {
  let scheduled: matchesService.NewMatch[] = [];
  const { isNew } = await runTournamentCommand(
    { actorId: userId, tournamentId: id, name: "draw", key, now },
    "Tournament",
    async (current, tx) => {
      assertUpTo(current, userId, "draw");
      if (!current.drawnAt) scheduled = await makeDraw(current, now, tx);
      return id;
    },
  );
  await matchesService.queueMatchJobs(scheduled);
  const record = await requireTournament(id);
  if (isNew) logTransition(userId, record, "draw");
  return toTournament(record, userId);
}

/** The caller holds the tournament's lock, and queues the jobs of the matches returned. */
export async function makeDraw(
  tournament: repo.TournamentRecord,
  now: Date,
  tx: RepositoryContext,
): Promise<matchesService.NewMatch[]> {
  const { id, status, closesAt, format, matches } = tournament;
  if (status === "CANCELLED") throw new HttpError(409, "This tournament is cancelled", "CONFLICT");
  if (now < closesAt) throw new HttpError(409, "The draw takes place after entries close", "CONFLICT");
  if (matches.some((match) => match.startAt <= now)) {
    throw new HttpError(409, "It's too late for the draw: the first match should have started", "CONFLICT");
  }

  const places = tournament.places as TournamentPlaces;
  // An archived Team doesn't play, so it counts as withdrawn.
  const locks = await lockTeamsAndPitches(await entriesRepo.findAcceptedTeamIds(id, tx), tournament, tx);
  const teamIds = [...locks.activeTeamIds];
  if (teamIds.length < TOURNAMENT_MIN_TEAMS[places]) {
    throw refuse(`The draw needs at least ${TOURNAMENT_MIN_TEAMS[places]} Teams, and there are ${teamIds.length}`);
  }
  const strengths = await teamsService.getTeamStrengths(teamIds.map((teamId) => ({ teamId, format })), tx);
  const strengthOf = (teamId: string) => strengths.get(teamsService.strengthKey(teamId, format))!;

  const seed = randomUUID();
  const drawn = drawGroups(places, teamIds.map((teamId) => ({ id: teamId, strength: strengthOf(teamId) })), seed);
  const teamAt = new Map(drawn.map(({ group, place, teamId }) => [`${group}${place}`, teamId]));
  const empty = groupNames(places)
    .flatMap((group) => [1, 2, 3, 4].map((place) => `${group}${place}`))
    .filter((place) => !teamAt.has(place));

  await declineUnanswered(tournament, now, tx);
  await entriesRepo.saveDraw(id, drawn.map((team) => ({ ...team, drawStrength: strengthOf(team.teamId) })), tx);
  await repo.deleteGroupMatchesOf(id, empty, tx);
  await repo.updateTournament(id, { status: "DRAWN", drawnAt: now, drawSeed: seed }, tx);

  // In the knockout, "A1" is who wins group A.
  const groupMatches = matches.filter((match) => match.stage === "GROUP");
  const paired = groupMatches.flatMap((match) => {
    const homeTeamId = teamAt.get(match.home);
    const awayTeamId = teamAt.get(match.away);
    return homeTeamId && awayTeamId ? [{ match, homeTeamId, awayTeamId, isPlayed: true, walkover: null }] : [];
  });
  const scheduled = await saveChanges(tournament, paired, locks.pitches, now, tx);
  await announceDraw(await requireTournament(id, tx), tx);
  return scheduled;
}
