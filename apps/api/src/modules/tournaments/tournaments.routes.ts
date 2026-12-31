import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import { tournamentEntriesRouter } from "./entries/entries.routes";
import { tournamentMovesRouter } from "./moves/moves.routes";
import { tournamentPlayerViewRouter } from "./player-view/player-view.routes";
import { tournamentHostingRouter, tournamentProposalsRouter } from "./proposals/proposals.routes";
import { tournamentScoresRouter } from "./scores/scores.routes";
import * as c from "./tournaments.controller";

export const tournamentsRouter: Router = Router();

tournamentsRouter.use(requireAuth);
// Before the rest, because Players use them too.
tournamentsRouter.use("/proposals", tournamentProposalsRouter);
tournamentsRouter.use("/hosting", tournamentHostingRouter);
tournamentsRouter.use("/:id/entries", tournamentEntriesRouter);
tournamentsRouter.use(tournamentPlayerViewRouter);

/** Up to the Host, who can be a Player (Spec 27), and cancelling to the Pitch Owner too. */
const host = requireRole("PLAYER", "PITCH_OWNER");
tournamentsRouter.patch("/:id", host, asyncHandler(c.updateTournamentHandler));
tournamentsRouter.post("/:id/cancel", host, asyncHandler(c.cancelTournamentHandler));
tournamentsRouter.post("/:id/draw", host, asyncHandler(c.drawTournamentHandler));

/** For the Pitch Owner only, also when a Player hosts. */
tournamentsRouter.use(requireRole("PITCH_OWNER"));

tournamentsRouter.post("/schedule", asyncHandler(c.proposeTournamentScheduleHandler));
tournamentsRouter.post("/schedule/check", asyncHandler(c.checkTournamentScheduleHandler));
tournamentsRouter.post("/", asyncHandler(c.publishTournamentHandler));
tournamentsRouter.get("/hosted", asyncHandler(c.listHostedTournamentsHandler));
tournamentsRouter.get("/:id", asyncHandler(c.getTournamentHandler));
tournamentsRouter.patch("/:id/price/payment", asyncHandler(c.updatePricePaymentHandler));
tournamentsRouter.use("/:id/matches", tournamentScoresRouter);
tournamentsRouter.use("/:id/matches", tournamentMovesRouter);
