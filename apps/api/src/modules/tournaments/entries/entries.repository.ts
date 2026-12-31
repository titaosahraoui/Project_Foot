import type { Prisma, TournamentEntry } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import type { RepositoryContext } from "../../../lib/transaction";

export type EntryRecord = TournamentEntry;

export function findEntry(
  where: { id: string; tournamentId: string } | { tournamentId: string; teamId: string },
  db: RepositoryContext = prisma,
): Promise<EntryRecord | null> {
  return db.tournamentEntry.findFirst({ where });
}

export function findEntries(tournamentId: string): Promise<EntryRecord[]> {
  return prisma.tournamentEntry.findMany({ where: { tournamentId }, orderBy: [{ askedAt: "asc" }, { id: "asc" }] });
}

/** Asks for a place, also for a Team that withdrew. */
export async function saveAskedEntry(
  { tournamentId, teamId, askedAt }: { tournamentId: string; teamId: string; askedAt: Date },
  db: RepositoryContext,
): Promise<string> {
  const { id } = await db.tournamentEntry.upsert({
    where: { tournamentId_teamId: { tournamentId, teamId } },
    create: { tournamentId, teamId, askedAt },
    update: { state: "ASKED", askedAt },
    select: { id: true },
  });
  return id;
}

export function updateEntry(
  id: string,
  data: Prisma.TournamentEntryUncheckedUpdateInput,
  db: RepositoryContext,
): Promise<EntryRecord> {
  return db.tournamentEntry.update({ where: { id }, data });
}

export async function findAcceptedTeamIds(tournamentId: string, db: RepositoryContext): Promise<string[]> {
  const entries = await db.tournamentEntry.findMany({
    where: { tournamentId, state: "ACCEPTED" },
    select: { teamId: true },
  });
  return entries.map((entry) => entry.teamId);
}

/** Unless the Host removed the Team first. */
export async function withdrawTeam(tournamentId: string, teamId: string, db: RepositoryContext): Promise<void> {
  await db.tournamentEntry.updateMany({
    where: { tournamentId, teamId, state: "ACCEPTED" },
    data: { state: "WITHDRAWN" },
  });
}

/** How often a Team withdrew from a tournament after its draw. */
export function countLateWithdrawals(teamId: string, db: RepositoryContext = prisma): Promise<number> {
  return db.tournamentEntry.count({ where: { teamId, state: "WITHDRAWN", group: { not: null } } });
}

/** Where archived Teams, or those of `teamIds`, are still accepted in a tournament that isn't over. */
export function findArchivedEntries(teamIds?: string[]): Promise<{ tournamentId: string; teamId: string }[]> {
  return prisma.tournamentEntry.findMany({
    where: {
      teamId: { in: teamIds },
      state: "ACCEPTED",
      team: { status: "ARCHIVED" },
      tournament: { status: { not: "CANCELLED" }, matches: { some: { homeScore: null } } },
    },
    select: { tournamentId: true, teamId: true },
    orderBy: { tournamentId: "asc" },
  });
}

/** Declines the requests the Host didn't answer before entries closed. */
export async function declineUnanswered(tournamentId: string, db: RepositoryContext): Promise<number> {
  const { count } = await db.tournamentEntry.updateMany({
    where: { tournamentId, state: "ASKED" },
    data: { state: "DECLINED", unanswered: true },
  });
  return count;
}

/** They wait for an answer again, because entries reopened. */
export async function reopenUnanswered(tournamentId: string, db: RepositoryContext): Promise<void> {
  await db.tournamentEntry.updateMany({
    where: { tournamentId, unanswered: true },
    data: { state: "ASKED", unanswered: false },
  });
}

/** Also a Team that was accepted and has withdrawn since. */
export async function hasAcceptedOrPaidEntry(tournamentId: string, db: RepositoryContext): Promise<boolean> {
  const entry = await db.tournamentEntry.findFirst({
    where: { tournamentId, OR: [{ acceptedAt: { not: null } }, { paymentStatus: "PAID_AT_VENUE" }] },
    select: { id: true },
  });
  return entry !== null;
}

/** The other tournaments these Teams are in, with the times of their matches. */
export function findOtherTournamentsOfTeams(
  { teamIds, tournamentId }: { teamIds: string[]; tournamentId: string },
  db: RepositoryContext = prisma,
): Promise<{ id: string; name: string; matches: { startAt: Date; endAt: Date }[] }[]> {
  return db.tournament.findMany({
    where: {
      id: { not: tournamentId },
      status: { not: "CANCELLED" },
      entries: { some: { teamId: { in: teamIds }, state: "ACCEPTED" } },
    },
    select: { id: true, name: true, matches: { select: { startAt: true, endAt: true } } },
  });
}

/** Places the Teams drawn. The other accepted ones can't play, and those still waiting are declined. */
export async function saveDraw(
  tournamentId: string,
  drawn: { teamId: string; group: string; place: number; drawStrength: number }[],
  db: RepositoryContext,
): Promise<void> {
  for (const { teamId, ...data } of drawn) {
    await db.tournamentEntry.update({ where: { tournamentId_teamId: { tournamentId, teamId } }, data });
  }
  await db.tournamentEntry.updateMany({
    where: { tournamentId, state: "ACCEPTED", group: null },
    data: { state: "WITHDRAWN" },
  });
  await db.tournamentEntry.updateMany({
    where: { tournamentId, state: "ASKED" },
    data: { state: "DECLINED" },
  });
}
