import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import type { RepositoryContext } from "../../lib/transaction";

const team = { select: { id: true, name: true, logoUrl: true } };
const host = { select: { displayName: true } };
const withMatches = {
  host,
  matches: { orderBy: { number: "asc" }, include: { homeTeam: team, awayTeam: team } },
} satisfies Prisma.TournamentInclude;

/** What the database has for every tournament that has opened, and maybe not for a proposal (./proposals). */
export interface Terms {
  status: "OPEN" | "DRAWN" | "CANCELLED";
  closesAt: Date;
  durationMinutes: number;
  entryFeeAmountMinor: number;
  prize: string;
}
export type Opened<T> = Omit<T, keyof Terms> & Pick<Terms, keyof T & keyof Terms>;
const OPENED = { in: ["OPEN", "DRAWN", "CANCELLED"] } satisfies Prisma.EnumTournamentStatusFilter;
/** The rows of a query that leaves out proposals. */
export const asOpened = <T>(rows: Promise<T[]>) => rows as unknown as Promise<Opened<T>[]>;

export type TournamentRecord = Opened<Prisma.TournamentGetPayload<{ include: typeof withMatches }>>;
export type TournamentMatchRecord = Prisma.TournamentMatchGetPayload<object>;

export async function createTournament(
  data: Prisma.TournamentUncheckedCreateInput,
  matches: Prisma.TournamentMatchCreateManyTournamentInput[],
  db: RepositoryContext,
): Promise<string> {
  const { id } = await db.tournament.create({
    data: { ...data, matches: { createMany: { data: matches } } },
    select: { id: true },
  });
  return id;
}

/** Null for a proposal: until entries open, nothing can be done with it as a tournament. */
export async function findTournamentById(
  id: string,
  db: RepositoryContext = prisma,
): Promise<TournamentRecord | null> {
  const [record] = await asOpened(
    db.tournament.findMany({ where: { id, status: OPENED }, include: withMatches }),
  );
  return record ?? null;
}

/** Every tournament on this owner's Pitches, whoever hosts it, the newest first, with only what their list counts. */
export function findTournamentsOfPitchOwner(pitchOwnerId: string) {
  return asOpened(
    prisma.tournament.findMany({
      where: { pitchOwnerId, status: OPENED },
      include: {
        host,
        matches: { select: { id: true, startAt: true, endAt: true } },
        entries: { select: { state: true, paymentStatus: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
  );
}

/** What this owner's tournaments bring in, of those whose first match starts in from..to. */
export function findPayments(pitchOwnerId: string, { from, to }: { from: Date; to: Date }) {
  return asOpened(
    prisma.tournament.findMany({
      where: {
        pitchOwnerId,
        status: OPENED,
        matches: { some: { startAt: { gte: from, lt: to } }, none: { startAt: { lt: from } } },
      },
      select: {
        status: true,
        entryFeeAmountMinor: true,
        priceAmountMinor: true,
        pricePaymentStatus: true,
        entries: { select: { state: true, paymentStatus: true } },
      },
    }),
  );
}

/** The tournaments whose draw hasn't been made. */
export function findOpenTournaments(): Promise<{ id: string; closesAt: Date }[]> {
  return asOpened(prisma.tournament.findMany({ where: { status: "OPEN" }, select: { id: true, closesAt: true } }));
}

/** Until the transaction ends, nothing else changes the tournament. */
export async function lockTournamentById(id: string, db: RepositoryContext): Promise<void> {
  await db.$queryRaw`SELECT "id" FROM "tournaments" WHERE "id" = ${id} FOR UPDATE`;
}

/** Cancels it, which frees every time it holds. */
export async function cancelTournament(
  id: string,
  cancellation: { cancelledAt: Date; cancellationReason: string; cancelledByUserId: string | null },
  db: RepositoryContext,
): Promise<void> {
  await db.tournament.update({
    where: { id },
    data: {
      status: "CANCELLED",
      ...cancellation,
      matches: { updateMany: { where: {}, data: { holdsTime: false } } },
    },
  });
}

export async function updateTournament(
  id: string,
  data: Prisma.TournamentUncheckedUpdateInput,
  db: RepositoryContext,
): Promise<void> {
  await db.tournament.update({ where: { id }, data });
}

/** Until the transaction ends, nothing else changes the tournaments of this Host, proposals included. */
export async function lockTournamentsOfHost(hostId: string, db: RepositoryContext): Promise<void> {
  await db.$queryRaw`SELECT "id" FROM "tournaments" WHERE "hostId" = ${hostId} ORDER BY "id" FOR UPDATE`;
}

/** Those of this Host that still have something to come. */
export function findUnfinishedTournamentsOfHost(
  hostId: string,
  now: Date,
  db: RepositoryContext,
): Promise<TournamentRecord[]> {
  return asOpened(
    db.tournament.findMany({
      where: { hostId, OR: [{ status: "OPEN" }, { status: "DRAWN", matches: { some: { endAt: { gt: now } } } }] },
      include: withMatches,
      orderBy: { id: "asc" },
    }),
  );
}

/**
 * Erases what this Host wrote to the Pitch Owner and to the Teams. The name and the prize stay: the
 * Teams entered for them. Returns the tournaments they cancelled and the Entries they removed.
 */
export async function eraseHostTexts(
  hostId: string,
  db: RepositoryContext,
): Promise<{ cancelledIds: string[]; removedEntryIds: string[] }> {
  await db.tournament.updateMany({ where: { hostId }, data: { message: null, note: null } });
  const cancelled = await db.tournament.updateManyAndReturn({
    where: { cancelledByUserId: hostId },
    data: { cancellationReason: null },
    select: { id: true },
  });
  // Before the Draw, only the Host removes a Team.
  const removed = await db.tournamentEntry.updateManyAndReturn({
    where: { tournament: { hostId }, state: "REMOVED", group: null },
    data: { removalReason: null },
    select: { id: true },
  });
  return { cancelledIds: cancelled.map(({ id }) => id), removedEntryIds: removed.map(({ id }) => id) };
}

export function findMatchById(id: string, db: RepositoryContext = prisma): Promise<TournamentMatchRecord | null> {
  return db.tournamentMatch.findUnique({ where: { id } });
}

/** The tournament and the stage of each of these matches. */
export function findMatchTournaments(ids: string[], db: RepositoryContext = prisma) {
  return db.tournamentMatch.findMany({
    where: { id: { in: ids } },
    select: { id: true, stage: true, group: true, tournament: { select: { id: true, name: true } } },
  });
}

export async function findMatchNumbers(tournamentId: string, db: RepositoryContext): Promise<Map<string, number>> {
  const matches = await db.tournamentMatch.findMany({ where: { tournamentId }, select: { id: true, number: true } });
  return new Map(matches.map((match) => [match.id, match.number]));
}

export async function updateMatch(
  id: string,
  data: Prisma.TournamentMatchUncheckedUpdateInput,
  db: RepositoryContext,
): Promise<void> {
  await db.tournamentMatch.update({ where: { id }, data });
}

/** Deletes the group matches of these places ("A4"), which frees their times. */
export async function deleteGroupMatchesOf(
  tournamentId: string,
  places: string[],
  db: RepositoryContext,
): Promise<void> {
  await db.tournamentMatch.deleteMany({
    where: { tournamentId, stage: "GROUP", OR: [{ home: { in: places } }, { away: { in: places } }] },
  });
}

/** The matches that hold time on the Pitches, overlapping from..to. */
export function findHeldTimes(
  { pitchIds, from, to }: { pitchIds: string[]; from: Date; to: Date },
  db: RepositoryContext = prisma,
): Promise<{ id: string; pitchId: string; startAt: Date; endAt: Date }[]> {
  return db.tournamentMatch.findMany({
    where: { pitchId: { in: pitchIds }, holdsTime: true, startAt: { lt: to }, endAt: { gt: from } },
    select: { id: true, pitchId: true, startAt: true, endAt: true },
    orderBy: { startAt: "asc" },
  });
}
