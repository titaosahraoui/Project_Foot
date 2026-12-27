import type {
  BookingOutcomeDisputeStatus,
  BookingTeamOutcomeType,
  Prisma,
} from "@prisma/client";
import { prisma } from "../../lib/prisma";
import type { RepositoryContext } from "../../lib/transaction";

export const disputeInclude = {
  captain: {
    select: {
      id: true,
      displayName: true,
      email: true,
    },
  },
  resolvedBy: {
    select: {
      id: true,
      displayName: true,
      email: true,
    },
  },
  teamOutcome: {
    include: {
      team: {
        select: {
          id: true,
          name: true,
          logoUrl: true,
        },
      },
      report: {
        include: {
          owner: {
            select: {
              id: true,
              displayName: true,
              email: true,
            },
          },
        },
      },
      booking: {
        include: {
          pitch: {
            select: {
              id: true,
              name: true,
              address: true,
              city: true,
            },
          },
          challengerTeam: {
            select: {
              id: true,
              name: true,
            },
          },
          opponentTeam: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.BookingOutcomeDisputeInclude;

export type BookingOutcomeDisputeWithRelations =
  Prisma.BookingOutcomeDisputeGetPayload<{
    include: typeof disputeInclude;
  }>;

export function findBookingOutcomeDisputes(
  filters?: { status?: BookingOutcomeDisputeStatus },
  db: RepositoryContext = prisma,
): Promise<BookingOutcomeDisputeWithRelations[]> {
  const where: Prisma.BookingOutcomeDisputeWhereInput = {};
  if (filters?.status) {
    where.status = filters.status;
  }
  return db.bookingOutcomeDispute.findMany({
    where,
    include: disputeInclude,
    orderBy: { createdAt: "desc" },
  });
}

export function findBookingOutcomeDisputeById(
  id: string,
  db: RepositoryContext = prisma,
): Promise<BookingOutcomeDisputeWithRelations | null> {
  return db.bookingOutcomeDispute.findUnique({
    where: { id },
    include: disputeInclude,
  });
}

export async function updateDisputeAndOutcome(
  data: {
    disputeId: string;
    teamOutcomeId: string;
    resolverId: string;
    selectedOutcome: BookingTeamOutcomeType;
    reason: string;
    resolvedAt: Date;
    /** Replaces what the Captain wrote, once their account is deleted. */
    openingReason?: string;
  },
  db: RepositoryContext = prisma,
): Promise<BookingOutcomeDisputeWithRelations> {
  await db.bookingTeamOutcome.update({
    where: { id: data.teamOutcomeId },
    data: {
      type: data.selectedOutcome,
      state: "RESOLVED",
      finalizedAt: data.resolvedAt,
    },
  });

  return db.bookingOutcomeDispute.update({
    where: { id: data.disputeId },
    data: {
      status: "RESOLVED",
      resolvedById: data.resolverId,
      resolvedAt: data.resolvedAt,
      resolutionNotes: data.reason,
      reason: data.openingReason,
    },
    include: disputeInclude,
  });
}
