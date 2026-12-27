import type { SignInProvider, User } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import type { RepositoryContext, TransactionContext } from "../../../lib/transaction";

// ---- Nonces ----

/** Saves a new nonce and clears those nobody used in time. */
export async function createNonce(nonce: string, expiresAt: Date, now: Date): Promise<void> {
  await prisma.signInNonce.deleteMany({ where: { expiresAt: { lte: now } } });
  await prisma.signInNonce.create({ data: { nonce, expiresAt } });
}

export async function isNonceLive(nonce: string, now: Date): Promise<boolean> {
  return (await prisma.signInNonce.count({ where: { nonce, expiresAt: { gt: now } } })) === 1;
}

/** False if another sign-in used it first. */
export async function consumeNonce(nonce: string, now: Date, tx: TransactionContext): Promise<boolean> {
  const { count } = await tx.signInNonce.deleteMany({ where: { nonce, expiresAt: { gt: now } } });
  return count === 1;
}

// ---- Accounts ----

export async function findConnectedUser(
  provider: SignInProvider,
  subject: string,
  db: RepositoryContext = prisma,
): Promise<User | null> {
  const connection = await db.connectedAccount.findUnique({
    where: { provider_subject: { provider, subject } },
    include: { user: true },
  });
  return connection?.user ?? null;
}

export function findUserByEmail(email: string) {
  return prisma.user.findUnique({ where: { email }, include: { connectedAccounts: true } });
}

/**
 * The account as it is now, locked until the transaction ends. The strongest lock: it also waits for,
 * and then holds off, any session being created for the account.
 */
export async function lockUser(id: string, tx: TransactionContext): Promise<User | null> {
  await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ${id} FOR UPDATE`;
  return tx.user.findUnique({ where: { id } });
}

export function createPlayer(data: { email: string; displayName: string }, tx: TransactionContext) {
  return tx.user.create({ data: { ...data, emailTyped: false } });
}

export function removePassword(userId: string, tx: TransactionContext): Promise<User> {
  return tx.user.update({ where: { id: userId }, data: { passwordHash: null } });
}

/** The account is now its address's proven owner's: the password goes, and nobody can take it over again. */
export function handOver(userId: string, tx: TransactionContext): Promise<User> {
  return tx.user.update({ where: { id: userId }, data: { passwordHash: null, emailTyped: false } });
}

// ---- Connected accounts ----

export async function createConnection(
  data: { provider: SignInProvider; subject: string; userId: string; encryptedRefreshToken: string | null },
  tx: TransactionContext,
): Promise<void> {
  await tx.connectedAccount.create({ data });
}

export async function replaceRefreshToken(
  provider: SignInProvider,
  subject: string,
  encryptedRefreshToken: string,
  tx: TransactionContext,
): Promise<void> {
  await tx.connectedAccount.update({
    where: { provider_subject: { provider, subject } },
    data: { encryptedRefreshToken },
  });
}

/** Removes the account's connections, or only this provider's, and leaves an Apple token to be revoked. */
export async function removeConnections(
  userId: string,
  now: Date,
  tx: TransactionContext,
  provider?: SignInProvider,
): Promise<void> {
  const connections = await tx.connectedAccount.findMany({ where: { userId, provider } });
  await tx.appleTokenRevocation.createMany({
    data: connections.flatMap(({ encryptedRefreshToken }) =>
      encryptedRefreshToken ? [{ encryptedRefreshToken, nextAttemptAt: now }] : [],
    ),
  });
  await tx.connectedAccount.deleteMany({ where: { userId, provider } });
}

// ---- Apple tokens to revoke ----

export function findDueRevocations(now: Date, take: number) {
  return prisma.appleTokenRevocation.findMany({
    where: { nextAttemptAt: { lte: now } },
    orderBy: { nextAttemptAt: "asc" },
    take,
  });
}

export async function deleteRevocation(id: string): Promise<void> {
  await prisma.appleTokenRevocation.deleteMany({ where: { id } });
}

export async function postponeRevocation(id: string, attempts: number, nextAttemptAt: Date): Promise<void> {
  await prisma.appleTokenRevocation.updateMany({ where: { id }, data: { attempts, nextAttemptAt } });
}
