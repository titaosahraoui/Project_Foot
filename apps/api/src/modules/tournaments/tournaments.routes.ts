import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import * as c from "./tournaments.controller";

/** For the Pitch's owner only, who is the Host of every tournament for now (Spec 26). */
export const tournamentsRouter: Router = Router();

tournamentsRouter.use(requireAuth, requireRole("PITCH_OWNER"));

tournamentsRouter.post("/schedule", asyncHandler(c.proposeTournamentScheduleHandler));
tournamentsRouter.post("/schedule/check", asyncHandler(c.checkTournamentScheduleHandler));
tournamentsRouter.post("/", asyncHandler(c.publishTournamentHandler));
tournamentsRouter.get("/:id", asyncHandler(c.getTournamentHandler));
tournamentsRouter.post("/:id/cancel", asyncHandler(c.cancelTournamentHandler));
