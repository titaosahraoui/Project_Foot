import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAuth } from "../../middleware/require-auth";
import * as c from "./matches.controller";
import { repliesRouter } from "./replies/replies.routes";

export const matchesRouter: Router = Router();

matchesRouter.get(
  "/mine",
  requireAuth,
  asyncHandler(c.getMyMatchesHandler),
);

matchesRouter.get(
  "/owner",
  requireAuth,
  asyncHandler(c.getOwnerMatchesHandler),
);

matchesRouter.get(
  "/by-booking/:bookingId",
  requireAuth,
  asyncHandler(c.getMatchByBookingHandler),
);

matchesRouter.get(
  "/:id/lineups",
  requireAuth,
  asyncHandler(c.getMatchLineupsHandler),
);

matchesRouter.put(
  "/:id/lineups/:teamId",
  requireAuth,
  asyncHandler(c.putMatchLineupHandler),
);

matchesRouter.use("/:id/replies", repliesRouter);

matchesRouter.get(
  "/:id",
  requireAuth,
  asyncHandler(c.getMatchHandler),
);

matchesRouter.post(
  "/:id/result-submissions",
  requireAuth,
  asyncHandler(c.submitResultHandler),
);

matchesRouter.post(
  "/:id/results",
  requireAuth,
  asyncHandler(c.submitResultHandler),
);

matchesRouter.get(
  "/:id/results",
  requireAuth,
  asyncHandler(c.getMatchResultStatusHandler),
);

matchesRouter.post(
  "/:id/result-disputes",
  requireAuth,
  asyncHandler(c.disputeMatchResultHandler),
);

matchesRouter.post(
  "/:id/disputes",
  requireAuth,
  asyncHandler(c.disputeMatchResultHandler),
);

matchesRouter.post(
  "/:id/dispute",
  requireAuth,
  asyncHandler(c.disputeMatchResultHandler),
);

matchesRouter.post(
  "/:id/results/dispute",
  requireAuth,
  asyncHandler(c.disputeMatchResultHandler),
);
