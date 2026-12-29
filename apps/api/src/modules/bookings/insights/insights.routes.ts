import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import { requireAuth } from "../../../middleware/require-auth";
import { requireRole } from "../../../middleware/require-role";
import * as c from "./insights.controller";

/** What an owner's Pitches bring in. Only for the owner: an Admin is refused too. */
export const insightsRouter: Router = Router();

insightsRouter.use(requireAuth, requireRole("PITCH_OWNER"));

insightsRouter.get("/", asyncHandler(c.getInsightsHandler));
insightsRouter.get("/bookings", asyncHandler(c.listInsightsBookingsHandler));
