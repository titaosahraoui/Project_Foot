import type { ClientSurface, Prisma, User } from "@prisma/client";
import { prisma } from "../../lib/prisma";

export function findByEmail(email: string) {
  return prisma.user.findUnique({ where: { email } });
}

export function findById(id: string) {
  return prisma.user.findUnique({ where: { id } });
}

export function createUser(data: Prisma.UserCreateInput) {
  return prisma.user.create({ data });
}

/** The account's password flag. */
export function findPasswordFlag(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { mustChangePassword: true },
  });
}

/**
 * One of the account's refresh sessions, by its id, with the account's password flag. One joined
 * query, so checking a request costs one database round-trip. Null if the account has no such session.
 */
export async function findSessionState(userId: string, sessionId: string) {
  const rows = await prisma.$queryRaw<
    { revokedAt: Date | null; replacedByJti: string | null; mustChangePassword: boolean }[]
  >`
    SELECT s."revokedAt", s."replacedByJti", u."mustChangePassword"
    FROM "refresh_sessions" s
    JOIN "users" u ON u."id" = s."userId"
    WHERE s."jti" = ${sessionId} AND s."userId" = ${userId}
  `;
  return rows[0] ?? null;
}

/** Case-insensitive lookup for refusing a duplicate before an account is created. Sign-in still matches exactly. */
export function findByEmailIgnoringCase(email: string) {
  return prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
  });
}

/**
 * Store the new password, clear any required change, and sign out every session of the account
 * except `keepSessionId`, all in one transaction.
 */
export function replacePasswordAndRevokeOtherSessions(input: {
  userId: string;
  passwordHash: string;
  keepSessionId?: string;
}): Promise<User> {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: input.userId },
      data: { passwordHash: input.passwordHash, mustChangePassword: false },
    });
    await tx.refreshSession.updateMany({
      where: {
        userId: input.userId,
        revokedAt: null,
        ...(input.keepSessionId ? { jti: { not: input.keepSessionId } } : {}),
      },
      data: { revokedAt: now, lastUsedAt: now },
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

export function createRefreshSession(input: {
  jti: string;
  userId: string;
  surface: ClientSurface;
  expiresAt: Date;
}) {
  return prisma.refreshSession.create({ data: input });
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

export async function revokeRefreshSession(jti: string): Promise<void> {
  const now = new Date();
  await prisma.refreshSession.updateMany({
    where: { jti, revokedAt: null },
    data: { revokedAt: now, lastUsedAt: now },
  });
}
