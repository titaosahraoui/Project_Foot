import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import { authRateLimit } from "../../../middleware/rate-limit";
import {
  appleSignInHandler,
  getSignInMethodsHandler,
  googleSignInHandler,
  issueNonceHandler,
} from "./external-sign-in.controller";

export const externalSignInRouter: Router = Router();

externalSignInRouter.get("/methods", getSignInMethodsHandler);
externalSignInRouter.post("/nonce", authRateLimit, asyncHandler(issueNonceHandler));
externalSignInRouter.post("/google", authRateLimit, asyncHandler(googleSignInHandler));
externalSignInRouter.post("/apple", authRateLimit, asyncHandler(appleSignInHandler));
