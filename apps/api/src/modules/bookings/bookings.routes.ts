import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import * as c from "./bookings.controller";
import { directBookingsRouter } from "./direct-bookings/direct-bookings.routes";
import { insightsRouter } from "./insights/insights.routes";
import { weeklyBookingsRouter } from "./weekly-bookings/weekly-bookings.routes";

export const bookingsRouter: Router = Router();

bookingsRouter.post("/", requireAuth, asyncHandler(c.createBookingHandler));
bookingsRouter.get("/mine", requireAuth, asyncHandler(c.getMyBookingsHandler));
bookingsRouter.get("/owner", requireAuth, asyncHandler(c.getOwnerBookingsHandler));
bookingsRouter.get("/owner/actions", requireAuth, asyncHandler(c.getOwnerActionsHandler));
bookingsRouter.use("/owner/direct", directBookingsRouter);
bookingsRouter.use("/owner/weekly", weeklyBookingsRouter);
bookingsRouter.use("/owner/insights", insightsRouter);
bookingsRouter.get("/action-queue", requireAuth, asyncHandler(c.getViewerActionQueueHandler));
bookingsRouter.get("/teams/:teamId/reliability", requireAuth, asyncHandler(c.getTeamReliabilityHandler));

// Team outcomes / Captain responses
bookingsRouter.post("/team-outcomes/:id/accept", requireAuth, asyncHandler(c.acceptTeamOutcomeHandler));
bookingsRouter.post("/team-outcomes/:id/dispute", requireAuth, asyncHandler(c.disputeTeamOutcomeHandler));
bookingsRouter.get("/team-outcomes/:id", requireAuth, asyncHandler(c.getTeamOutcomeHandler));

// Outcome reporting under booking ID
bookingsRouter.post("/:id/outcome-report", requireAuth, asyncHandler(c.reportBookingOutcomeHandler));
bookingsRouter.get("/:id/outcome-report", requireAuth, asyncHandler(c.getBookingOutcomeReportHandler));

// Booking actions & details
bookingsRouter.get("/:id", requireAuth, asyncHandler(c.getBookingHandler));
bookingsRouter.get("/", requireAuth, asyncHandler(c.listBookingsHandler));
bookingsRouter.post("/:id/confirm", requireAuth, asyncHandler(c.confirmBookingHandler));
bookingsRouter.post("/:id/decline", requireAuth, asyncHandler(c.declineBookingHandler));
bookingsRouter.post("/:id/cancel", requireAuth, asyncHandler(c.cancelBookingHandler));
bookingsRouter.patch(
  "/:id/payment",
  requireAuth,
  requireRole("PITCH_OWNER"),
  asyncHandler(c.updateBookingPaymentStatusHandler),
);
