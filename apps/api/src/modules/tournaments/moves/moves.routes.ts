import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import * as c from "./moves.controller";

/** Under /tournaments/:id/matches, for Pitch Owners only. */
export const tournamentMovesRouter: Router = Router({ mergeParams: true });

tournamentMovesRouter.post("/:tournamentMatchId/move", asyncHandler(c.moveMatchHandler));
