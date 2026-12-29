import type { MatchReply, MatchReplyAnswer } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import type { RepositoryContext } from "../../../lib/transaction";

export function findReplies(
  matchIds: string[],
  teamIds: string[],
  db: RepositoryContext = prisma,
): Promise<MatchReply[]> {
  return db.matchReply.findMany({ where: { matchId: { in: matchIds }, teamId: { in: teamIds } } });
}

export async function saveReply(
  { matchId, teamId, userId, answer, setById }: {
    matchId: string;
    teamId: string;
    userId: string;
    answer: MatchReplyAnswer;
    setById: string;
  },
  db: RepositoryContext,
): Promise<void> {
  await db.matchReply.upsert({
    where: { matchId_teamId_userId: { matchId, teamId, userId } },
    create: { matchId, teamId, userId, answer, setById },
    update: { answer, setById },
  });
}

/** Turns a Player's In for this Team, if they gave one, into their own Out. */
export async function withdrawIn(
  matchId: string,
  teamId: string,
  userId: string,
  db: RepositoryContext,
): Promise<void> {
  await db.matchReply.updateMany({
    where: { matchId, teamId, userId, answer: "IN" },
    data: { answer: "OUT", setById: userId },
  });
}

/** A Player's own Out for this Team, unless they have a Reply already. */
export async function addOutIfNoReply(
  matchId: string,
  teamId: string,
  userId: string,
  db: RepositoryContext,
): Promise<void> {
  await db.matchReply.createMany({
    data: { matchId, teamId, userId, answer: "OUT", setById: userId },
    skipDuplicates: true,
  });
}

export async function deleteRepliesOf(userId: string, db: RepositoryContext): Promise<void> {
  await db.matchReply.deleteMany({ where: { userId } });
}
