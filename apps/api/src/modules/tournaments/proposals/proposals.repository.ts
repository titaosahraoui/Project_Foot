import type { Prisma } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import type { RepositoryContext } from "../../../lib/transaction";

const withMatches = { matches: { orderBy: { number: "asc" } } } satisfies Prisma.TournamentInclude;
type Row = Prisma.TournamentGetPayload<{ include: typeof withMatches }>;
/** A tournament that a Player proposed, whatever became of it. */
export type ProposalRecord = Omit<Row, "hostTeamId" | "proposedPitchId" | "firstDay" | "lastDay"> & {
  hostTeamId: string;
  proposedPitchId: string;
  firstDay: Date;
  lastDay: Date;
};
/** One the Pitch Owner started has none of these, and a Team or a Pitch is never deleted. */
const PROPOSED_BY_A_PLAYER = {
  hostTeamId: { not: null },
  proposedPitchId: { not: null },
} satisfies Prisma.TournamentWhereInput;
const asProposals = (rows: Promise<Row[]>) => rows as Promise<ProposalRecord[]>;

/** Waiting for an answer from one of the two. */
export const WAITING = ["PROPOSED", "OFFERED"] satisfies Prisma.TournamentUncheckedCreateInput["status"][];

export async function createProposal(
  data: Prisma.TournamentUncheckedCreateInput,
  db: RepositoryContext,
): Promise<string> {
  const { id } = await db.tournament.create({ data, select: { id: true } });
  return id;
}

export async function findProposalById(id: string, db: RepositoryContext = prisma): Promise<ProposalRecord | null> {
  const [record] = await asProposals(
    db.tournament.findMany({ where: { id, ...PROPOSED_BY_A_PLAYER }, include: withMatches }),
  );
  return record ?? null;
}

export async function updateProposal(
  id: string,
  data: Prisma.TournamentUncheckedUpdateInput,
  db: RepositoryContext,
): Promise<void> {
  await db.tournament.update({ where: { id }, data });
}

/** Those the Pitch Owner or the Host still has time to answer, the most urgent first. */
export function findWaitingProposals(pitchOwnerId: string, now: Date): Promise<ProposalRecord[]> {
  return asProposals(
    prisma.tournament.findMany({
      where: { pitchOwnerId, status: { in: WAITING }, respondBy: { gt: now }, ...PROPOSED_BY_A_PLAYER },
      include: withMatches,
      orderBy: [{ respondBy: "asc" }, { id: "asc" }],
    }),
  );
}

/** The ones this Host waits for or has to answer, also past the deadline. */
export function findUnansweredOfHost(hostId: string, db: RepositoryContext): Promise<ProposalRecord[]> {
  return asProposals(
    db.tournament.findMany({ where: { hostId, status: { in: WAITING }, ...PROPOSED_BY_A_PLAYER }, include: withMatches }),
  );
}

/** Every one that waits for an answer, also past its deadline. */
export function findUnanswered(): Promise<ProposalRecord[]> {
  return asProposals(
    prisma.tournament.findMany({ where: { status: { in: WAITING }, ...PROPOSED_BY_A_PLAYER }, include: withMatches }),
  );
}

/** The tournament this Player hosts, from the proposal until its last match. */
export function findCurrentTournamentOf(hostId: string, now: Date, db: RepositoryContext = prisma) {
  return db.tournament.findFirst({
    where: {
      hostId,
      OR: [
        { status: { in: WAITING }, respondBy: { gt: now } },
        { status: "OPEN" },
        { status: "DRAWN", matches: { some: { endAt: { gt: now } } } },
      ],
    },
    select: { id: true, name: true, status: true, respondBy: true },
    orderBy: { createdAt: "desc" },
  });
}
