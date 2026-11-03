import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import * as c from "./admin.controller";

export const adminRouter: Router = Router();

adminRouter.use(requireAuth);
adminRouter.use(requireRole("ADMIN"));

adminRouter.get(
  "/booking-outcome-disputes",
  asyncHandler(c.listBookingOutcomeDisputesHandler),
);

adminRouter.post(
  "/booking-outcome-disputes/:id/resolve",
  asyncHandler(c.resolveBookingOutcomeDisputeHandler),
);

adminRouter.get(
  "/match-result-disputes",
  asyncHandler(c.listMatchResultDisputesHandler),
);

adminRouter.post(
  "/match-result-disputes/:id/resolve",
  asyncHandler(c.resolveMatchResultDisputeHandler),
);
