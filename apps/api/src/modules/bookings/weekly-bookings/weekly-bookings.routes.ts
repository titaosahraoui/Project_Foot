import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import { requireAuth } from "../../../middleware/require-auth";
import { requireRole } from "../../../middleware/require-role";
import * as c from "./weekly-bookings.controller";

/** For the Pitch's owner only, like Direct Bookings. */
export const weeklyBookingsRouter: Router = Router();

weeklyBookingsRouter.use(requireAuth, requireRole("PITCH_OWNER"));

weeklyBookingsRouter.post("/check", asyncHandler(c.checkWeeklyBookingHandler));
weeklyBookingsRouter.post("/", asyncHandler(c.createWeeklyBookingHandler));
weeklyBookingsRouter.get("/ending", asyncHandler(c.getEndingWeeklyBookingsHandler));
weeklyBookingsRouter.get("/:id", asyncHandler(c.getWeeklyBookingHandler));
weeklyBookingsRouter.patch("/:id", asyncHandler(c.updateWeeklyBookingHandler));
weeklyBookingsRouter.post("/:id/extend/check", asyncHandler(c.checkExtendWeeklyBookingHandler));
weeklyBookingsRouter.post("/:id/extend", asyncHandler(c.extendWeeklyBookingHandler));
weeklyBookingsRouter.post("/:id/stop", asyncHandler(c.stopWeeklyBookingHandler));
