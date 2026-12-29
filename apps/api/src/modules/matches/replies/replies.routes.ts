import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import { requireAuth } from "../../../middleware/require-auth";
import * as c from "./replies.controller";

export const repliesRouter: Router = Router({ mergeParams: true });

repliesRouter.use(requireAuth);

repliesRouter.get("/:teamId", asyncHandler(c.getTeamRepliesHandler));
repliesRouter.put("/:teamId/:userId", asyncHandler(c.setReplyHandler));
