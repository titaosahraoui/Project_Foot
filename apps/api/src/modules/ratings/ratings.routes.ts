import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler";
import * as c from "./ratings.controller";

export const ratingsRouter: Router = Router();

// Leaderboard route
ratingsRouter.get("/leaderboard", asyncHandler(c.getLeaderboardHandler));

// Team rating and history routes
ratingsRouter.get("/teams/:teamId/history", asyncHandler(c.getTeamRatingHistoryHandler));
ratingsRouter.get("/teams/:teamId", asyncHandler(c.getTeamRatingHandler));
