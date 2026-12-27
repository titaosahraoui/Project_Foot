import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import { requireAuth } from "../../../middleware/require-auth";
import { requireRole } from "../../../middleware/require-role";
import { deleteMyAccount } from "./account-deletion.controller";

/** Mounted at /users/me/deletion. */
export const accountDeletionRouter: Router = Router();

accountDeletionRouter.post("/", requireAuth, requireRole("PLAYER"), asyncHandler(deleteMyAccount));
