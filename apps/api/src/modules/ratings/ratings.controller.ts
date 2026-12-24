import type { Request, Response } from "express";
import {
  idSchema,
  leaderboardQuerySchema,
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

export async function getLeaderboardHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = leaderboardQuerySchema.parse(req.query);
  const leaderboard = await service.getLeaderboard(query);
  res.json(leaderboard);
}
