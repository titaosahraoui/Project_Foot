import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import { requireAuth } from "../../../middleware/require-auth";
import { requireRole } from "../../../middleware/require-role";
import * as c from "./direct-bookings.controller";

/** For the Pitch's owner only: customers' details never reach anyone else, Admins included. */
export const directBookingsRouter: Router = Router();

directBookingsRouter.use(requireAuth, requireRole("PITCH_OWNER"));

directBookingsRouter.post("/", asyncHandler(c.createDirectBookingHandler));
directBookingsRouter.get("/", asyncHandler(c.listDirectBookingsHandler));
directBookingsRouter.get("/:id", asyncHandler(c.getDirectBookingHandler));
directBookingsRouter.patch("/:id", asyncHandler(c.updateDirectBookingHandler));
directBookingsRouter.post("/:id/cancel", asyncHandler(c.cancelDirectBookingHandler));
directBookingsRouter.post("/:id/did-not-come", asyncHandler(c.directBookingDidNotComeHandler));
directBookingsRouter.patch("/:id/payment", asyncHandler(c.updateDirectBookingPaymentHandler));
