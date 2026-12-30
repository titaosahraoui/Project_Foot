import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler";
import { inviteRateLimit } from "../../middleware/rate-limit";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import { teamLinkRouter } from "./team-link/team-link.routes";
import * as c from "./teams.controller";

export const teamsRouter: Router = Router();

// All team routes require authentication.
teamsRouter.use(requireAuth);

// Competition is Player-only (ADR 0002). Team profile and reliability reads stay open to any signed-in Role.
const player = requireRole("PLAYER");
const isOpenRead = (req: { method: string; path: string }) =>
  req.method === "GET" &&
  (/^\/(?!invitations$|mine$)[^/]+$/.test(req.path) || /^\/[^/]+\/reliability$/.test(req.path));
teamsRouter.use((req, res, next) => (isOpenRead(req) ? next() : player(req, res, next)));

// Static routes must come before the dynamic "/:id" routes.
teamsRouter.get("/invitations", asyncHandler(c.myInvitationsHandler));
teamsRouter.post("/invitations/:id/accept", asyncHandler(c.acceptInvitationHandler));
teamsRouter.post("/invitations/:id/decline", asyncHandler(c.declineInvitationHandler));
teamsRouter.get("/mine", asyncHandler(c.getMyTeamsHandler));
teamsRouter.use(teamLinkRouter);

teamsRouter.post("/", asyncHandler(c.createTeamHandler));
teamsRouter.get("/:id/reliability", asyncHandler(c.getTeamReliabilityHandler));
teamsRouter.get("/:id", asyncHandler(c.getTeamHandler));
teamsRouter.patch("/:id", asyncHandler(c.updateTeamHandler));
teamsRouter.post("/:id/captain-transfer", asyncHandler(c.transferCaptainHandler));
teamsRouter.post("/:id/archive", asyncHandler(c.archiveTeamHandler));
teamsRouter.post("/:id/reactivate", asyncHandler(c.reactivateTeamHandler));
teamsRouter.get("/:id/lineups", asyncHandler(c.getLineupsHandler));
teamsRouter.put("/:id/lineups/:format", asyncHandler(c.setLineupHandler));
teamsRouter.post("/:id/invitations", inviteRateLimit, asyncHandler(c.inviteHandler));
teamsRouter.delete("/:id/members/:userId", asyncHandler(c.removeMemberHandler));
