import type { UpdateProfileInput } from "@footconnect/shared";
import { prisma } from "../../lib/prisma";
import type { RepositoryContext } from "../../lib/transaction";

export function findById(id: string) {
  return prisma.user.findUnique({ where: { id } });
}

export function updateProfile(id: string, data: UpdateProfileInput) {
  // A request still under way when the account is deleted must not write to it again.
  return prisma.user.update({ where: { id, deletedAt: null }, data });
}

export async function findDeletedIds(
  ids: string[],
  db: RepositoryContext = prisma,
): Promise<string[]> {
  if (ids.length === 0) return [];
  const users = await db.user.findMany({
    where: { id: { in: ids }, deletedAt: { not: null } },
    select: { id: true },
  });
  return users.map((user) => user.id);
}
