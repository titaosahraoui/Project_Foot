import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import { requireAuth } from "../../../middleware/require-auth";
import { requireRole } from "../../../middleware/require-role";
import * as c from "./game-options.controller";

export const gameOptionsRouter: Router = Router({ mergeParams: true });

gameOptionsRouter.use(requireAuth);
gameOptionsRouter.use(requireRole("PITCH_OWNER"));

gameOptionsRouter.get("/", asyncHandler(c.listGameOptionsHandler));
gameOptionsRouter.post("/", asyncHandler(c.createGameOptionHandler));
gameOptionsRouter.patch("/:optionId", asyncHandler(c.updateGameOptionHandler));
