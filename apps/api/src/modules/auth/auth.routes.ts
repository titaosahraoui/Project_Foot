import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler";
import { requireAccessToken } from "../../middleware/require-auth";
import {
  changePasswordHandler,
  loginHandler,
  logoutHandler,
  refreshHandler,
  registerHandler,
} from "./auth.controller";

export const authRouter: Router = Router();

authRouter.post("/register", asyncHandler(registerHandler));
authRouter.post("/login", asyncHandler(loginHandler));
authRouter.post("/refresh", asyncHandler(refreshHandler));
authRouter.post("/logout", asyncHandler(logoutHandler));
// Open while a password change is required: changing it is the way out.
authRouter.post(
  "/change-password",
  requireAccessToken,
  asyncHandler(changePasswordHandler),
);
