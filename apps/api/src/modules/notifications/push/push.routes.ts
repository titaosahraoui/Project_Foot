import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import { requireRole } from "../../../middleware/require-role";
import {
  getSettingsHandler,
  registerDeviceHandler,
  removeDeviceHandler,
  updateSwitchesHandler,
} from "./push.controller";

/** The signed-in Player's phones and switches. Mounted at /notifications/push, behind requireAuth. */
export const pushRouter: Router = Router();

pushRouter.use(requireRole("PLAYER"));
pushRouter.post("/devices", asyncHandler(registerDeviceHandler));
// Not a DELETE: the phone's address stays out of the URL, and so out of the logs.
pushRouter.post("/devices/remove", asyncHandler(removeDeviceHandler));
pushRouter.get("/settings", asyncHandler(getSettingsHandler));
pushRouter.patch("/settings", asyncHandler(updateSwitchesHandler));
