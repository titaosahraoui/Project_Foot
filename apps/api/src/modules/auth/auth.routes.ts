import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler";
import { authRateLimit, passwordRateLimit } from "../../middleware/rate-limit";
import { requireAccessToken } from "../../middleware/require-auth";
import {
  changePasswordHandler,
  loginHandler,
  logoutHandler,
  refreshHandler,
  registerHandler,
} from "./auth.controller";
import { externalSignInRouter } from "./external-sign-in/external-sign-in.routes";
import { mySignInMethodsRouter } from "./my-sign-in-methods/my-sign-in-methods.routes";

export const authRouter: Router = Router();

authRouter.post("/register", authRateLimit, asyncHandler(registerHandler));
authRouter.post("/login", authRateLimit, asyncHandler(loginHandler));
authRouter.post("/refresh", authRateLimit, asyncHandler(refreshHandler));
authRouter.post("/logout", asyncHandler(logoutHandler));
authRouter.use(externalSignInRouter);
authRouter.use("/my-methods", mySignInMethodsRouter);
// Open while a password change is required: changing it is the way out.
authRouter.post(
  "/change-password",
  requireAccessToken,
  passwordRateLimit,
  asyncHandler(changePasswordHandler),
);
