import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import { passwordRateLimit } from "../../../middleware/rate-limit";
import { requireAuth } from "../../../middleware/require-auth";
import { requireRole } from "../../../middleware/require-role";
import {
  addPasswordHandler,
  connectAppleHandler,
  connectGoogleHandler,
  getMySignInMethodsHandler,
  removeMethodHandler,
} from "./my-sign-in-methods.controller";

/** The signed-in Player's own Sign-in methods. Mounted at /auth/my-methods. */
export const mySignInMethodsRouter: Router = Router();

mySignInMethodsRouter.use(requireAuth, requireRole("PLAYER"));
mySignInMethodsRouter.get("/", asyncHandler(getMySignInMethodsHandler));
mySignInMethodsRouter.post("/google", passwordRateLimit, asyncHandler(connectGoogleHandler));
mySignInMethodsRouter.post("/apple", passwordRateLimit, asyncHandler(connectAppleHandler));
mySignInMethodsRouter.post("/password", passwordRateLimit, asyncHandler(addPasswordHandler));
mySignInMethodsRouter.delete("/:method", asyncHandler(removeMethodHandler));
