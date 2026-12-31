import type { UpdateProfileInput, UpdatePushSwitchesDto } from "@footconnect/shared";
import { prisma } from "../../lib/prisma";
import type { RepositoryContext } from "../../lib/transaction";

export function findById(id: string) {
  return prisma.user.findUnique({ where: { id } });
}

export function findPlayerByCode(playerCode: string) {
  return prisma.user.findUnique({
    where: { playerCode, roles: { has: "PLAYER" }, deletedAt: null },
    select: { id: true },
  });
}

export function updateProfile(id: string, data: UpdateProfileInput) {
  // A request still under way when the account is deleted must not write to it again.
  return prisma.user.update({ where: { id, deletedAt: null }, data });
}

const pushSwitchColumns = {
  pushChallengesAndBookings: true,
  pushMatchDay: true,
  pushResults: true,
  pushTeams: true,
} as const;

export function findPushSwitches(ids: string[]) {
  return prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, ...pushSwitchColumns } });
}

export async function updatePushSwitches(
  id: string,
  { challengesAndBookings, matchDay, results, teams }: UpdatePushSwitchesDto,
): Promise<void> {
  await prisma.user.update({
    where: { id, deletedAt: null },
    data: {
      pushChallengesAndBookings: challengesAndBookings,
      pushMatchDay: matchDay,
      pushResults: results,
      pushTeams: teams,
    },
  });
}

/** The lock waits for a deletion under way, and holds off a new one until the transaction ends. */
export async function findDeletedIds(
  ids: string[],
  db: RepositoryContext = prisma,
): Promise<string[]> {
  if (ids.length === 0) return [];
  const users = await db.$queryRaw<{ id: string; deletedAt: Date | null }[]>`
    SELECT "id", "deletedAt" FROM "users" WHERE "id" = ANY(${ids}::text[]) ORDER BY "id" FOR SHARE
  `;
  return users.filter((user) => user.deletedAt).map((user) => user.id);
}

/** Until the transaction ends, no other one locks this account or deletes it. False once it is deleted. */
export async function lockUser(id: string, db: RepositoryContext): Promise<boolean> {
  const [user] = await db.$queryRaw<{ deletedAt: Date | null }[]>`
    SELECT "deletedAt" FROM "users" WHERE "id" = ${id} FOR NO KEY UPDATE
  `;
  return user !== undefined && user.deletedAt === null;
}
