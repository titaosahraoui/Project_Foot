import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAuth } from "../../middleware/require-auth";
import * as controller from "./notifications.controller";
import { pushRouter } from "./push/push.routes";

// ---------------------------------------------------------------------------
// Notifications Router (M13-T01)
// ---------------------------------------------------------------------------

export const notificationsRouter: Router = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.use("/push", pushRouter);
notificationsRouter.get("/", asyncHandler(controller.listNotifications));
notificationsRouter.post("/read-all", asyncHandler(controller.markAllRead));
notificationsRouter.post("/:id/read", asyncHandler(controller.markRead));
