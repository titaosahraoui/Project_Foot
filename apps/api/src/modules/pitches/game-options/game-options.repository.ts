import type { MatchFormat } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import type { RepositoryContext } from "../../../lib/transaction";

export function findGameOptionsByPitch(pitchId: string) {
  return prisma.gameOption.findMany({
    where: { pitchId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}

export function findGameOptionById(id: string, db: RepositoryContext = prisma) {
  return db.gameOption.findUnique({ where: { id } });
}

export function findActiveGameOptionForFormatAndDuration(
  pitchId: string,
  format: MatchFormat,
  durationMinutes: number,
) {
  return prisma.gameOption.findFirst({
    where: { pitchId, format, durationMinutes, isActive: true },
  });
}

export function createGameOption(
  pitchId: string,
  data: { format: MatchFormat; durationMinutes: number; priceAmountMinor: number; currency: string },
) {
  return prisma.gameOption.create({ data: { pitchId, ...data } });
}

export function updateGameOption(
  id: string,
  data: { priceAmountMinor?: number; isActive?: boolean },
) {
  return prisma.gameOption.update({ where: { id }, data });
}
