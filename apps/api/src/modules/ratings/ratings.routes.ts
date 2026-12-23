import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAuth } from "../../middleware/require-auth";
import * as c from "./ratings.controller";

export const ratingsRouter: Router = Router();

// Leaderboard route
ratingsRouter.get("/leaderboard", asyncHandler(c.getLeaderboardHandler));

// Team rating and history routes
ratingsRouter.get("/teams/:teamId/history", asyncHandler(c.getTeamRatingHistoryHandler));
ratingsRouter.get("/teams/:teamId", asyncHandler(c.getTeamRatingHandler));

// Player rating: signed-in accounts only, unlike the public routes above
ratingsRouter.get("/players/:userId", requireAuth, asyncHandler(c.getPlayerRatingHandler));
