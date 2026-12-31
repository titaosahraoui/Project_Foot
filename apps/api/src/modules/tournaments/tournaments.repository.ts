import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import type { RepositoryContext } from "../../lib/transaction";

const team = { select: { id: true, name: true, logoUrl: true } };
const withMatches = {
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

/** Every tournament of the Host, the newest first, with only what their list counts. */
export function findHostedTournaments(hostId: string) {
  return asOpened(
    prisma.tournament.findMany({
      where: { hostId, status: OPENED },
      include: {
        matches: { select: { id: true, startAt: true, endAt: true } },
        entries: { select: { state: true, paymentStatus: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
  );
}

/** The Entry Fees of the Host's tournaments whose first match starts in from..to. */
export function findEntryFees(hostId: string, { from, to }: { from: Date; to: Date }) {
  return asOpened(
    prisma.tournament.findMany({
      where: {
        hostId,
        status: OPENED,
        matches: { some: { startAt: { gte: from, lt: to } }, none: { startAt: { lt: from } } },
      },
      select: {
        status: true,
        entryFeeAmountMinor: true,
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
  { cancelledAt, cancellationReason }: { cancelledAt: Date; cancellationReason: string },
  db: RepositoryContext,
): Promise<void> {
  await db.tournament.update({
    where: { id },
    data: {
      status: "CANCELLED",
      cancelledAt,
      cancellationReason,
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
