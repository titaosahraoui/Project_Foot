import type {
  TournamentEntry,
  TournamentEntryCheck,
  UpdateEntryFeePaymentInput,
} from "@footconnect/shared";
import { logLifecycleTransition } from "../../../lib/observability";
import { withTransaction, type RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as matchesService from "../../matches/matches.service";
import * as teamsService from "../../teams/teams.service";
import { matchDay } from "../schedule";
import { lockTournamentById, type TournamentRecord } from "../tournaments.repository";
import {
  assertHost,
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

/** From the day of its first match to the day of its last. */
function datesOf(matches: { startAt: Date }[]): { first: string; last: string } {
  const days = matches.map((match) => matchDay(match.startAt)).sort();
  return { first: days[0]!, last: days.at(-1)! };
}

async function assertNoOverlap(tournament: TournamentRecord, teamId: string, tx: RepositoryContext): Promise<void> {
  const { first, last } = datesOf(tournament.matches);
  const others = await repo.findOtherTournamentsOfTeam({ teamId, tournamentId: tournament.id }, tx);
  const overlapping = others.find((other) => {
    const dates = datesOf(other.matches);
    return dates.first <= last && first <= dates.last;
  });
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

/** The matches the Team already has on the tournament's days, so its Captain knows before asking. */
export async function checkEntry(userId: string, tournamentId: string, teamId: string): Promise<TournamentEntryCheck> {
  await teamsService.assertActiveCaptain(teamId, userId);
  const { matches } = await requireTournament(tournamentId);
  const starts = matches.map((match) => match.startAt.getTime());
  const days = new Set(matches.map((match) => matchDay(match.startAt)));
  const nearby = await matchesService.getScheduledMatchesOfTeam(
    teamId,
    new Date(Math.min(...starts) - DAY_MS),
    new Date(Math.max(...starts) + DAY_MS),
  );
  return {
    matches: nearby
      .filter((match) => days.has(matchDay(match.startAt)))
      .map((match) => ({ ...match, startAt: match.startAt.toISOString(), endAt: match.endAt.toISOString() })),
  };
}

/** A Team can wait for several Hosts, and is in only one tournament at a time once accepted. */
export function askToEnter(
  userId: string,
  tournamentId: string,
  teamId: string,
  key: string,
  now: Date = new Date(),
): Promise<TournamentEntry> {
  return runEntryCommand(
    { actorId: userId, tournamentId, name: "ask", key, input: { teamId }, now },
    async (tournament, tx) => {
      const team = await teamsService.assertActiveCaptain(teamId, userId, false, tx);
      const existing = await repo.findEntry({ tournamentId, teamId }, tx);
      if (existing?.state === "ASKED" || existing?.state === "ACCEPTED") return existing.id;
      if (existing?.state === "DECLINED") throw conflict("The Host declined this Team");
      assertEntriesOpen(tournament, now);
      if (team.city !== tournament.city) {
        throw new HttpError(422, "Only Teams from the tournament's City can enter", "CONDITIONS_VIOLATION");
      }
      await assertNoOverlap(tournament, teamId, tx);
      return repo.saveAskedEntry({ tournamentId, teamId, askedAt: now }, tx);
    },
  );
}

export async function listEntries(userId: string, tournamentId: string): Promise<TournamentEntry[]> {
  const tournament = await requireTournament(tournamentId);
  assertHost(tournament, userId);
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
      assertHost(tournament, userId);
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
      assertHost(tournament, userId);
      const { state } = await requireEntry(tournamentId, id, tx);
      if (state === "DECLINED") return id;
      assertBeforeDraw(tournament);
      if (state !== "ASKED") throw conflict("This Team isn't waiting for an answer");
      await repo.updateEntry(id, { state: "DECLINED" }, tx);
      return id;
    },
  );
}

/** Free of consequences until the draw. After it, withdrawing comes with #366. */
export function withdrawEntry(
  userId: string,
  tournamentId: string,
  id: string,
  key: string,
  now: Date = new Date(),
): Promise<TournamentEntry> {
  return runEntryCommand(
    { actorId: userId, tournamentId, name: "withdraw", key, input: { entryId: id }, now },
    async (tournament, tx) => {
      const { state, teamId } = await requireEntry(tournamentId, id, tx);
      await teamsService.assertActiveCaptain(teamId, userId, true, tx);
      if (state === "WITHDRAWN") return id;
      assertBeforeDraw(tournament);
      if (state === "DECLINED") throw conflict("The Host declined this Team");
      await repo.updateEntry(id, { state: "WITHDRAWN" }, tx);
      return id;
    },
  );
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
    assertHost(tournament, userId);
    await requireEntry(tournamentId, id, tx);
    return { record: await repo.updateEntry(id, { paymentStatus }, tx), tournament };
  });
  const [entry] = await toEntries([record], tournament);
  return entry!;
}
