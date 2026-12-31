import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import * as c from "./scores.controller";

/** Under /tournaments/:id/matches, for Pitch Owners only. */
export const tournamentScoresRouter: Router = Router({ mergeParams: true });

tournamentScoresRouter.post("/:tournamentMatchId/score", asyncHandler(c.enterScoreHandler));
tournamentScoresRouter.post("/:tournamentMatchId/no-show", asyncHandler(c.reportNoShowHandler));
