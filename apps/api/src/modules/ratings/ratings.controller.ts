import type { Request, Response } from "express";
import {
  idSchema,
  leaderboardQuerySchema,
  markMatchesSeenInputSchema,
  paginationQuerySchema,
} from "@footconnect/shared";
import * as service from "./ratings.service";

export async function getTeamRatingHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const teamId = idSchema.parse(req.params.teamId);
  const rating = await service.getTeamRatingSummary(teamId);
  res.json(rating);
}

export async function getTeamRatingHistoryHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const teamId = idSchema.parse(req.params.teamId);
  const query = paginationQuerySchema.parse(req.query);
  const history = await service.getTeamRatingHistory(teamId, query);
  res.json(history);
}

export async function getPlayerRatingHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const userId = idSchema.parse(req.params.userId);
  res.json(await service.getPlayerRating(userId));
}

export async function getMyPromotionHandler(
  req: Request,
  res: Response,
): Promise<void> {
  res.json(await service.getWaitingPromotion(req.userId!));
}

export async function markMyMatchesSeenHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { matchNumber } = markMatchesSeenInputSchema.parse(req.body);
  res.json(await service.markMatchesSeen(req.userId!, matchNumber));
}

export async function getLeaderboardHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = leaderboardQuerySchema.parse(req.query);
  const leaderboard = await service.getLeaderboard(query);
  res.json(leaderboard);
}
