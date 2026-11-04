import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAccessToken, requireAuth } from "../../middleware/require-auth";
import { getMe, updateMe } from "./users.controller";

export const usersRouter: Router = Router();

// Reading one's own account stays open while a password change is required.
usersRouter.get("/me", requireAccessToken, asyncHandler(getMe));
usersRouter.patch("/me", requireAuth, asyncHandler(updateMe));
