import "express";
import type { UserRole } from "@footconnect/shared";

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAccessToken after verifying the access token. */
      userId?: string;
      userRoles?: UserRole[];
      /** The refresh session the access token was issued under, when it records one. */
      sessionId?: string;
      /** Set by requireAccessToken: whether the account must replace its temporary password first. */
      passwordChangeRequired?: boolean;
    }
  }
}
