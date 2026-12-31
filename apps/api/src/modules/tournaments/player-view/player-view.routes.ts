import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import { requireRole } from "../../../middleware/require-role";
import * as c from "./player-view.controller";

/** What a Player reads, signed in already. A Captain asks and withdraws under /entries. */
export const tournamentPlayerViewRouter: Router = Router();

const player = requireRole("PLAYER");

tournamentPlayerViewRouter.get("/", player, asyncHandler(c.listPlayerTournamentsHandler));
tournamentPlayerViewRouter.get("/won", player, asyncHandler(c.listTournamentsWonHandler));
tournamentPlayerViewRouter.get("/:id/player-view", player, asyncHandler(c.getPlayerTournamentHandler));
