import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import { requireRole } from "../../../middleware/require-role";
import * as c from "./proposals.controller";

/** Signed in already. A Player proposes a tournament and answers the offer, which its Pitch Owner makes. */
export const tournamentProposalsRouter: Router = Router();
export const tournamentHostingRouter: Router = Router();

const player = requireRole("PLAYER");
const pitchOwner = requireRole("PITCH_OWNER");

tournamentHostingRouter.get("/", player, asyncHandler(c.getHostingHandler));

tournamentProposalsRouter.post("/", player, asyncHandler(c.proposeTournamentHandler));
tournamentProposalsRouter.get("/:id", asyncHandler(c.getProposalHandler));

tournamentProposalsRouter.get("/", pitchOwner, asyncHandler(c.listProposalsHandler));
tournamentProposalsRouter.post("/:id/decline", pitchOwner, asyncHandler(c.declineProposalHandler));
tournamentProposalsRouter.post("/:id/offer", pitchOwner, asyncHandler(c.offerTournamentHandler));
tournamentProposalsRouter.post("/:id/withdraw-offer", pitchOwner, asyncHandler(c.withdrawOfferHandler));

// Who the Host is depends on the proposal, so the service checks it.
tournamentProposalsRouter.post("/:id/refuse", player, asyncHandler(c.refuseProposalHandler));
tournamentProposalsRouter.post("/:id/confirm", player, asyncHandler(c.confirmOfferHandler));
