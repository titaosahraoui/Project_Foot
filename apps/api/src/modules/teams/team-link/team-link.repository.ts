import type { TeamLink } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import type { RepositoryContext } from "../../../lib/transaction";

export function findLiveLink(
  teamId: string,
  now: Date,
  db: RepositoryContext = prisma,
): Promise<TeamLink | null> {
  return db.teamLink.findUnique({ where: { teamId, expiresAt: { gt: now } } });
}

/** Gives the Team this link, in place of the one it had. */
export function saveLink({ teamId, ...link }: TeamLink, db: RepositoryContext): Promise<TeamLink> {
  return db.teamLink.upsert({ where: { teamId }, create: { teamId, ...link }, update: link });
}

/** The Team this code lets a Player join now, or null. */
export async function findTeamIdToJoin(
  code: string,
  now: Date,
  db: RepositoryContext = prisma,
): Promise<string | null> {
  const link = await db.teamLink.findUnique({
    where: { code, expiresAt: { gt: now }, team: { status: "ACTIVE" } },
    select: { teamId: true },
  });
  return link?.teamId ?? null;
}
