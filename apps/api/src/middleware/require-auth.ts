import type { NextFunction, Request, Response } from "express";
import { verifyAccessToken } from "../lib/jwt";
import { accountAccessState } from "../modules/auth/auth.service";
import { HttpError } from "./error-handler";

/**
 * Verifies the Bearer access token, attaches userId, roles and sessionId to the request, and
 * refuses the token once its session has ended. It does not check the password-change flag:
 * only routes an account with a pending change may use (changing the password, reading one's
 * own account) call this directly. Everything else uses requireAuth.
 */
export function requireAccessToken(req: Request, _res: Response, next: NextFunction): void {
  const header = req.header("authorization");
  if (!header?.startsWith("Bearer ")) {
    throw new HttpError(401, "Missing or invalid Authorization header");
  }
  const token = header.slice("Bearer ".length);
  try {
    const payload = verifyAccessToken(token);
    req.userId = payload.userId;
    req.userRoles = payload.roles;
    req.sessionId = payload.sessionId;
  } catch {
    throw new HttpError(401, "Invalid or expired token");
  }

  // One database read per request answers both checks.
  accountAccessState(req.userId!, req.sessionId!).then((state) => {
    if (state.sessionEnded) {
      next(new HttpError(401, "This session has ended. Sign in again.", "UNAUTHENTICATED"));
      return;
    }
    req.passwordChangeRequired = state.passwordChangeRequired;
    next();
  }, next);
}

/**
 * For protected routes: a valid access token from an account that has replaced its temporary
 * password, whose session has not ended. Both are read from the database on every request, so a
 * token issued before a password reset, or before its session was signed out, is refused too.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  requireAccessToken(req, res, (error?: unknown) => {
    if (error) return next(error);
    if (req.passwordChangeRequired) {
      next(
        new HttpError(
          403,
          "Change your temporary password before continuing.",
          "PASSWORD_CHANGE_REQUIRED",
        ),
      );
      return;
    }
    next();
  });
}
