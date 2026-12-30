import { randomUUID } from "node:crypto";
import { DELETED_PLAYER_NAME } from "@footconnect/shared";
import { prisma } from "../../../lib/prisma";
import type { RepositoryContext } from "../../../lib/transaction";

/** The account that signs in with this email. A deleted one has given its email up. */
export function findAccountByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email, deletedAt: null },
    select: { id: true, displayName: true, roles: true },
  });
}

/**
 * Locks the account until the transaction ends, so it is deleted once. Null if it doesn't exist.
 * The lock lets others go on naming the Player: a match being confirmed must not wait for this.
 */
export async function lockAccount(
  id: string,
  db: RepositoryContext,
): Promise<{ deletedAt: Date | null; passwordHash: string | null } | null> {
  const rows = await db.$queryRaw<{ deletedAt: Date | null; passwordHash: string | null }[]>`
    SELECT "deletedAt", "passwordHash" FROM "users" WHERE "id" = ${id} FOR NO KEY UPDATE
  `;
  return rows[0] ?? null;
}

/**
 * Empties the row of everything that says who the Player was, and frees their email. The Player
 * code stays, finding nobody, so it is never given to someone else.
 */
export async function eraseAccount(id: string, now: Date, db: RepositoryContext): Promise<void> {
  await db.user.update({
    where: { id },
    data: {
      email: `deleted-${randomUUID()}@deleted.invalid`, // not the id: anyone could register it first
      passwordHash: "deleted", // not a hash, so no password matches it
      displayName: DELETED_PLAYER_NAME,
      mustChangePassword: false,
      skillLevel: null,
      position: null,
      lat: null,
      lng: null,
      cities: [],
      bio: null,
      avatarUrl: null,
      pushChallengesAndBookings: true,
      pushMatchDay: true,
      pushResults: true,
      pushTeams: true,
      deletedAt: now,
    },
  });
}
