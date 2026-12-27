import { prisma } from "../../../lib/prisma";
import type { RepositoryContext, TransactionContext } from "../../../lib/transaction";

/** The account with its connected Google and Apple accounts. Null once it is deleted. */
export function findAccount(userId: string, db: RepositoryContext = prisma) {
  return db.user.findUnique({ where: { id: userId, deletedAt: null }, include: { connectedAccounts: true } });
}
export type Account = NonNullable<Awaited<ReturnType<typeof findAccount>>>;

export async function setPassword(userId: string, passwordHash: string, tx: TransactionContext): Promise<void> {
  await tx.user.update({ where: { id: userId }, data: { passwordHash } });
}
