import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import { requireRole } from "../../../middleware/require-role";
import * as c from "./entries.controller";

/** Under /tournaments/:id/entries, signed in already. A Captain asks and withdraws; the Host and the Pitch Owner do the rest. */
export const tournamentEntriesRouter: Router = Router({ mergeParams: true });

const captain = requireRole("PLAYER");
const host = requireRole("PLAYER", "PITCH_OWNER");

tournamentEntriesRouter.get("/check", captain, asyncHandler(c.checkEntryHandler));
tournamentEntriesRouter.post("/", captain, asyncHandler(c.askToEnterHandler));
tournamentEntriesRouter.post("/:entryId/withdraw", captain, asyncHandler(c.withdrawEntryHandler));

tournamentEntriesRouter.get("/", host, asyncHandler(c.listEntriesHandler));
tournamentEntriesRouter.post("/:entryId/accept", host, asyncHandler(c.acceptEntryHandler));
tournamentEntriesRouter.post("/:entryId/decline", host, asyncHandler(c.declineEntryHandler));
tournamentEntriesRouter.post("/:entryId/remove", host, asyncHandler(c.removeEntryHandler));
tournamentEntriesRouter.patch("/:entryId/payment", host, asyncHandler(c.updateEntryFeePaymentHandler));
