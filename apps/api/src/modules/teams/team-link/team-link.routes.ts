import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import { teamCodeRateLimit } from "../../../middleware/rate-limit";
import * as c from "./team-link.controller";

/** Mounted inside `teamsRouter`, after its access checks. */
export const teamLinkRouter: Router = Router();

teamLinkRouter.get("/:id/link", asyncHandler(c.getLinkHandler));
teamLinkRouter.post("/:id/link", asyncHandler(c.createLinkHandler));
teamLinkRouter.post("/:id/link/reset", asyncHandler(c.resetLinkHandler));

// The code travels in the body, so it stays out of the request logs.
teamLinkRouter.post("/links/lookup", teamCodeRateLimit, asyncHandler(c.lookUpCodeHandler));
teamLinkRouter.post("/links/join", teamCodeRateLimit, asyncHandler(c.joinHandler));
