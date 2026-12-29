import type { ClientSurface, Prisma, User } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import type { RepositoryContext, TransactionContext } from "../../lib/transaction";

export function findByEmail(email: string) {
  return prisma.user.findUnique({ where: { email } });
}

export function findById(id: string) {
  return prisma.user.findUnique({ where: { id } });
}

export function createUser(data: Prisma.UserCreateInput) {
  return prisma.user.create({ data });
}

/**
 * One of the account's refresh sessions, by its id, with the account's password flag. One joined
 * query, so checking a request costs one database round-trip. Null if the account has no such session.
 */
export async function findSessionState(userId: string, sessionId: string) {
  const rows = await prisma.$queryRaw<
    {
      revokedAt: Date | null;
      replacedByJti: string | null;
      mustChangePassword: boolean;
      accountDeleted: boolean;
    }[]
  >`
    SELECT s."revokedAt", s."replacedByJti", u."mustChangePassword",
      u."deletedAt" IS NOT NULL AS "accountDeleted"
    FROM "refresh_sessions" s
    JOIN "users" u ON u."id" = s."userId"
    WHERE s."jti" = ${sessionId} AND s."userId" = ${userId}
  `;
  return rows[0] ?? null;
}

/**
 * Stores the new password and clears any required change. Null, and nothing changes, if the password
 * is no longer the one that was checked: whoever changed or removed it must not be overruled.
 */
export async function replacePassword(
  input: { userId: string; currentPasswordHash: string; passwordHash: string },
  tx: TransactionContext,
): Promise<User | null> {
  const { count } = await tx.user.updateMany({
    where: { id: input.userId, deletedAt: null, passwordHash: input.currentPasswordHash },
    data: { passwordHash: input.passwordHash, mustChangePassword: false },
  });
  if (count !== 1) return null;
  return tx.user.findUniqueOrThrow({ where: { id: input.userId } });
}

/**
 * Whether the session can still be renewed. If so, whatever would end it waits for the transaction.
 * First the account, as in rotateRefreshSession, so the two never wait for each other.
 */
export async function lockLiveSession(
  userId: string,
  jti: string,
  tx: TransactionContext,
): Promise<boolean> {
  await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ${userId} FOR KEY SHARE`;
  const sessions = await tx.$queryRaw<unknown[]>`
    SELECT 1 FROM "refresh_sessions"
    WHERE "jti" = ${jti} AND "userId" = ${userId} AND "revokedAt" IS NULL FOR SHARE
  `;
  return sessions.length === 1;
}

/** Signs the account out everywhere except in this session. */
export async function revokeOtherSessions(
  userId: string,
  keepSessionId: string,
  now: Date,
  db: RepositoryContext,
): Promise<void> {
  await db.refreshSession.updateMany({
    where: { userId, revokedAt: null, jti: { not: keepSessionId } },
    data: { revokedAt: now, lastUsedAt: now },
  });
}

/** Accounts with the Pitch Owner role, newest first. */
export function listPitchOwners() {
  return prisma.user.findMany({
    where: { roles: { has: "PITCH_OWNER" } },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Give a Pitch Owner a new password that must be changed, and sign out every one of their sessions,
 * in one transaction. Null if the id is not a Pitch Owner.
 */
export function replacePitchOwnerPasswordAndRevokeAllSessions(input: {
  userId: string;
  passwordHash: string;
}): Promise<User | null> {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findFirst({
      where: { id: input.userId, roles: { has: "PITCH_OWNER" } },
      select: { id: true },
    });
    if (!target) return null;
    const user = await tx.user.update({
      where: { id: input.userId },
      data: { passwordHash: input.passwordHash, mustChangePassword: true },
    });
    await tx.refreshSession.updateMany({
      where: { userId: input.userId, revokedAt: null },
      data: { revokedAt: now, lastUsedAt: now },
    });
    // A session replaced by rotation still lets its access tokens work until they expire (see
    // accountAccessState). Forget the replacement so those tokens end with the rest.
    await tx.refreshSession.updateMany({
      where: { userId: input.userId, replacedByJti: { not: null } },
      data: { replacedByJti: null },
    });
    return user;
  });
}

export function createUserWithRefreshSession(input: {
  user: { email: string; passwordHash: string; displayName: string };
  session: { jti: string; surface: ClientSurface; expiresAt: Date };
}) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({ data: input.user });
    await tx.refreshSession.create({
      data: { ...input.session, userId: user.id },
    });
    return user;
  });
}

interface NewRefreshSession {
  jti: string;
  userId: string;
  surface: ClientSurface;
  expiresAt: Date;
}

export async function createRefreshSession(
  session: NewRefreshSession,
  db: RepositoryContext,
): Promise<void> {
  await db.refreshSession.create({ data: session });
}

/**
 * A session for someone who gave this password. False if the account no longer has it: checking takes
 * long enough for the address to be taken over meanwhile, which ends the sessions there are.
 */
export function createRefreshSessionWithPassword(
  session: NewRefreshSession,
  passwordHash: string,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const accounts = await tx.$queryRaw<unknown[]>`
      SELECT 1 FROM "users"
      WHERE "id" = ${session.userId} AND "passwordHash" = ${passwordHash} FOR SHARE
    `;
    if (accounts.length === 0) return false;
    await createRefreshSession(session, tx);
    return true;
  });
}

/** The session behind a refresh token, if it is still usable. */
export function findActiveRefreshSession(jti: string, userId: string) {
  return prisma.refreshSession.findFirst({
    where: { jti, userId, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { surface: true },
  });
}

export function rotateRefreshSession(input: {
  currentJti: string;
  userId: string;
  replacementJti: string;
  replacementSurface: ClientSurface;
  replacementExpiresAt: Date;
}): Promise<boolean> {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    // First the account, as when its address is taken over: that waits for the new session and ends it.
    await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ${input.userId} FOR KEY SHARE`;
    const consumed = await tx.refreshSession.updateMany({
      where: {
        jti: input.currentJti,
        userId: input.userId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        revokedAt: now,
        replacedByJti: input.replacementJti,
        lastUsedAt: now,
      },
    });
    if (consumed.count !== 1) return false;

    await tx.refreshSession.create({
      data: {
        jti: input.replacementJti,
        userId: input.userId,
        surface: input.replacementSurface,
        expiresAt: input.replacementExpiresAt,
      },
    });
    return true;
  });
}

export async function revokeRefreshSession(jti: string, db: RepositoryContext = prisma): Promise<void> {
  const now = new Date();
  await db.refreshSession.updateMany({
    where: { jti, revokedAt: null },
    data: { revokedAt: now, lastUsedAt: now },
  });
}

export async function deleteRefreshSessions(userId: string, db: RepositoryContext): Promise<void> {
  await db.refreshSession.deleteMany({ where: { userId } });
}
