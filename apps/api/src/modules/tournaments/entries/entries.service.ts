import type {
  RemoveTournamentEntryInput,
  TournamentEntry,
  TournamentEntryCheck,
  UpdateEntryFeePaymentInput,
  WithdrawTournamentEntryInput,
} from "@footconnect/shared";
import { logLifecycleTransition } from "../../../lib/observability";
import { withTransaction, type RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as bookingsService from "../../bookings/bookings.service";
import * as matchesService from "../../matches/matches.service";
import * as teamsService from "../../teams/teams.service";
import { isStillIn } from "../knockout";
import { getScheduledMatches, lockTeamsAndPitches, teamIdsOf, updateMatches, type Cancellation } from "../pairings";
import { haveDaysInCommon, matchDay } from "../schedule";
import { lockTournamentById, type TournamentRecord } from "../tournaments.repository";
import { announceAsked, announceEntry } from "../tournament-messages";
import {
  assertHostOrPitchOwner,
  assertUpTo,
  assertUpToNow,
  requireTournament,
  runTournamentCommand,
  type TournamentCommand,
} from "../tournaments.service";
import * as repo from "./entries.repository";

const DAY_MS = 24 * 60 * 60 * 1000;
const conflict = (message: string) => new HttpError(409, message, "CONFLICT");

async function toEntries(records: repo.EntryRecord[], { format }: TournamentRecord): Promise<TournamentEntry[]> {
  const teamIds = records.map((record) => record.teamId);
  const [teams, strengths] = await Promise.all([
    teamsService.getTeamsBatch(teamIds),
    teamsService.getTeamStrengths(teamIds.map((teamId) => ({ teamId, format }))),
  ]);
  return records.map((record) => {
    const { id, name, logoUrl, competitive, reliability } = teams.get(record.teamId)!;
    return {
      id: record.id,
      tournamentId: record.tournamentId,
      team: {
        id,
        name,
        logoUrl,
        division: competitive.division ?? null,
        strength: strengths.get(teamsService.strengthKey(id, format))!,
        reliability: reliability!,
      },
      state: record.state,
      paymentStatus: record.paymentStatus,
      askedAt: record.askedAt.toISOString(),
      group: record.group,
      place: record.place,
    };
  });
}

async function requireEntry(tournamentId: string, id: string, tx?: RepositoryContext): Promise<repo.EntryRecord> {
  const record = await repo.findEntry({ id, tournamentId }, tx);
  if (!record) throw new HttpError(404, "Entry not found", "NOT_FOUND");
  return record;
}

function assertBeforeDraw({ status }: TournamentRecord): void {
  if (status === "CANCELLED") throw conflict("This tournament is cancelled");
  if (status === "DRAWN") throw conflict("The draw has been made");
}

function assertEntriesOpen(tournament: TournamentRecord, now: Date): void {
  assertBeforeDraw(tournament);
  if (now >= tournament.closesAt) throw conflict("Entries are closed");
}

/** Another tournament the Team is in that has dates in common with this one. */
async function findOverlapping(tournament: TournamentRecord, teamId: string, tx?: RepositoryContext) {
  const others = await repo.findOtherTournamentsOfTeams({ teamIds: [teamId], tournamentId: tournament.id }, tx);
  return others.find((other) => haveDaysInCommon(tournament.matches, other.matches)) ?? null;
}

async function assertNoOverlap(tournament: TournamentRecord, teamId: string, tx: RepositoryContext): Promise<void> {
  const overlapping = await findOverlapping(tournament, teamId, tx);
  if (overlapping) throw conflict(`This Team is already in ${overlapping.name}, which has dates in common`);
}

/** Runs it once per key, and returns the Entry as it is now. */
async function runEntryCommand(
  command: TournamentCommand,
  work: (tournament: TournamentRecord, tx: RepositoryContext) => Promise<string>,
): Promise<TournamentEntry> {
  const { actorId, tournamentId, name } = command;
  const { id, isNew } = await runTournamentCommand(command, "TournamentEntry", work);
  const record = await requireEntry(tournamentId, id);
  if (isNew) {
    logLifecycleTransition({
      actorId,
      transition: `tournament_entry.${name}`,
      nextState: record.state,
      metadata: { tournamentId, entryId: id, teamId: record.teamId },
    });
  }
  const [entry] = await toEntries([record], await requireTournament(tournamentId));
  return entry!;
}

/** What the Team already has on the tournament's days, so its Captain knows before asking. */
export async function checkEntry(userId: string, tournamentId: string, teamId: string): Promise<TournamentEntryCheck> {
  await teamsService.assertActiveCaptain(teamId, userId);
  const tournament = await requireTournament(tournamentId);
  const { matches } = tournament;
  const starts = matches.map((match) => match.startAt.getTime());
  const days = new Set(matches.map((match) => matchDay(match.startAt)));
  const [overlapping, nearby] = await Promise.all([
    findOverlapping(tournament, teamId),
    matchesService.getScheduledMatchesOfTeam(
      teamId,
      new Date(Math.min(...starts) - DAY_MS),
      new Date(Math.max(...starts) + DAY_MS),
    ),
  ]);
  const isAtTheSameTime = (own: { startAt: Date; endAt: Date }) =>
    matches.some((match) => own.startAt < match.endAt && match.startAt < own.endAt);
  return {
    schedule: matches.map(({ number, stage, startAt, endAt }) => ({
      number,
      stage,
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
    })),
    overlapping: overlapping && { id: overlapping.id, name: overlapping.name },
    matches: nearby
      .filter((match) => days.has(matchDay(match.startAt)) || isAtTheSameTime(match))
      .map((match) => ({ ...match, startAt: match.startAt.toISOString(), endAt: match.endAt.toISOString() })),
  };
}

/** A Team can wait for several Hosts, and is in only one tournament at a time once accepted. */
export async function askToEnter(
  userId: string,
  tournamentId: string,
  teamId: string,
  key: string,
  now: Date = new Date(),
): Promise<TournamentEntry> {
  // Before the command, so a repeated request is checked too.
  const team = await teamsService.assertActiveCaptain(teamId, userId);
  return runEntryCommand(
    { actorId: userId, tournamentId, name: "ask", key, input: { teamId }, now },
    async (tournament, tx) => {
      const existing = await repo.findEntry({ tournamentId, teamId }, tx);
      if (existing?.state === "ASKED" || existing?.state === "ACCEPTED") return existing.id;
      if (existing?.state === "DECLINED") throw conflict("The Host declined this Team");
      if (existing?.state === "REMOVED") throw conflict("This Team was removed");
      assertEntriesOpen(tournament, now);
      if (team.city !== tournament.city) {
        throw new HttpError(422, "Only Teams from the tournament's City can enter", "CONDITIONS_VIOLATION");
      }
      await assertNoOverlap(tournament, teamId, tx);
      const id = await repo.saveAskedEntry({ tournamentId, teamId, askedAt: now }, tx);
      if (tournament.hostId !== userId) await announceAsked(tournament, { id, teamName: team.name }, now, tx);
      return id;
    },
  );
}

export async function listEntries(userId: string, tournamentId: string): Promise<TournamentEntry[]> {
  const tournament = await requireTournament(tournamentId);
  assertHostOrPitchOwner(tournament, userId);
  return toEntries(await repo.findEntries(tournamentId), tournament);
}

export function acceptEntry(
  userId: string,
  tournamentId: string,
  id: string,
  key: string,
  now: Date = new Date(),
): Promise<TournamentEntry> {
  return runEntryCommand(
    { actorId: userId, tournamentId, name: "accept", key, input: { entryId: id }, now },
    async (tournament, tx) => {
      assertUpTo(tournament, userId, "answerTeams");
      const { state, teamId } = await requireEntry(tournamentId, id, tx);
      if (state === "ACCEPTED") return id;
      assertEntriesOpen(tournament, now);
      if (state !== "ASKED") throw conflict("This Team isn't waiting for an answer");
      // Another tournament accepting the same Team waits here, then sees this Entry.
      if ((await teamsService.lockTeam(teamId, tx)) !== "ACTIVE") throw conflict("This Team is archived");
      if ((await repo.findAcceptedTeamIds(tournamentId, tx)).length >= tournament.places) {
        throw conflict("Every place is taken");
      }
      await assertNoOverlap(tournament, teamId, tx);
      await repo.updateEntry(id, { state: "ACCEPTED", acceptedAt: now }, tx);
      await announceEntry(tournament, { id, teamId }, "tournament.entry_accepted", now, tx);
      return id;
    },
  );
}

export function declineEntry(
  userId: string,
  tournamentId: string,
  id: string,
  key: string,
  now: Date = new Date(),
): Promise<TournamentEntry> {
  return runEntryCommand(
    { actorId: userId, tournamentId, name: "decline", key, input: { entryId: id }, now },
    async (tournament, tx) => {
      assertUpTo(tournament, userId, "answerTeams");
      const { state, teamId } = await requireEntry(tournamentId, id, tx);
      if (state === "DECLINED") return id;
      assertBeforeDraw(tournament);
      if (state !== "ASKED") throw conflict("This Team isn't waiting for an answer");
      await repo.updateEntry(id, { state: "DECLINED" }, tx);
      await announceEntry(tournament, { id, teamId }, "tournament.entry_declined", now, tx);
      return id;
    },
  );
}

/** Takes an accepted Team out. Once the draw is made, the matches it has left become Walkovers. */
async function leaveTournament(
  tournament: TournamentRecord,
  { id, teamId }: repo.EntryRecord,
  data: { state: "WITHDRAWN" } | { state: "REMOVED"; removalReason: string },
  cancellation: Cancellation,
  tx: RepositoryContext,
): Promise<matchesService.NewMatch[]> {
  if (tournament.status === "CANCELLED") throw conflict("This tournament is cancelled");
  if (tournament.status === "OPEN") {
    await repo.updateEntry(id, data, tx);
    return [];
  }
  const locks = await lockTeamsAndPitches(teamIdsOf(tournament), tournament, tx);
  if (!isStillIn(await getScheduledMatches(tournament, tx), teamId, new Date())) {
    throw conflict("This Team has no match left in this tournament");
  }
  await repo.updateEntry(id, data, tx);
  await bookingsService.recomputeTeamReliability(teamId, tx);
  return updateMatches(tournament.id, locks, cancellation, tx);
}

/** Free of consequences until the draw. After it, withdrawing counts as one late cancellation. */
export async function withdrawEntry(
  userId: string,
  tournamentId: string,
  id: string,
  input: WithdrawTournamentEntryInput,
  key: string,
  now: Date = new Date(),
): Promise<TournamentEntry> {
  // Before the command, so a repeated request is checked too.
  const { teamId } = await requireEntry(tournamentId, id);
  await teamsService.assertActiveCaptain(teamId, userId, true);
  let scheduled: matchesService.NewMatch[] = [];
  const entry = await runEntryCommand(
    { actorId: userId, tournamentId, name: "withdraw", key, input: { entryId: id, ...input }, now },
    async (tournament, tx) => {
      const current = await requireEntry(tournamentId, id, tx);
      if (current.state === "WITHDRAWN") return id;
      if (current.state === "DECLINED") throw conflict("The Host declined this Team");
      if (current.state === "REMOVED") throw conflict("This Team was removed");
      if (input.status === "OPEN" && tournament.status === "DRAWN") {
        throw conflict("The draw has been made. Check what withdrawing costs now.");
      }
      const cancellation = {
        cancelledByUserId: userId,
        responsibleTeamId: teamId,
        reason: "The Team withdrew from the tournament",
      };
      scheduled = await leaveTournament(tournament, current, { state: "WITHDRAWN" }, cancellation, tx);
      return id;
    },
  );
  await matchesService.queueMatchJobs(scheduled);
  return entry;
}

/** Takes a Team out: up to the Host before the draw, and to the Pitch Owner after it. It never changes the Team's reliability. */
export async function removeEntry(
  userId: string,
  tournamentId: string,
  id: string,
  { reason }: RemoveTournamentEntryInput,
  key: string,
  now: Date = new Date(),
): Promise<TournamentEntry> {
  let scheduled: matchesService.NewMatch[] = [];
  const entry = await runEntryCommand(
    { actorId: userId, tournamentId, name: "remove", key, input: { entryId: id, reason }, now },
    async (tournament, tx) => {
      assertUpTo(tournament, userId, "removeTeams");
      const current = await requireEntry(tournamentId, id, tx);
      if (current.state === "REMOVED") return id;
      assertUpToNow(tournament, userId, "removeTeams");
      if (current.state !== "ACCEPTED") throw conflict("This Team isn't in the tournament");
      const toldUserIds = await announceEntry(tournament, current, "tournament.entry_removed", now, tx, reason);
      const cancellation = { cancelledByUserId: userId, responsibleTeamId: null, reason, toldUserIds };
      const removal = { state: "REMOVED" as const, removalReason: reason };
      scheduled = await leaveTournament(tournament, current, removal, cancellation, tx);
      return id;
    },
  );
  await matchesService.queueMatchJobs(scheduled);
  return entry;
}

/** In any state, also once cancelled: a refund happens outside FootConnect, and the Host then undoes the mark. */
export async function updateEntryFeePayment(
  userId: string,
  tournamentId: string,
  id: string,
  { paymentStatus }: UpdateEntryFeePaymentInput,
): Promise<TournamentEntry> {
  const { record, tournament } = await withTransaction(async (tx) => {
    // The Entry Fee can't change while it's marked as paid.
    await lockTournamentById(tournamentId, tx);
    const tournament = await requireTournament(tournamentId, tx);
    assertUpToNow(tournament, userId, "markEntryFees");
    await requireEntry(tournamentId, id, tx);
    return { record: await repo.updateEntry(id, { paymentStatus }, tx), tournament };
  });
  const [entry] = await toEntries([record], tournament);
  return entry!;
}
