import jwt, { type SignOptions } from "jsonwebtoken";
import type { UserRole } from "@footconnect/shared";
import { env } from "../config/env";

export interface AccessTokenPayload {
  userId: string;
  roles: UserRole[];
  /** The refresh session this access token was issued under. Absent on tokens minted before sessions carried one. */
  sessionId?: string;
}

export interface RefreshTokenPayload {
  userId: string;
  jti: string;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  const options: SignOptions = {
    subject: payload.userId,
    expiresIn: env.ACCESS_TOKEN_TTL as SignOptions["expiresIn"],
  };
  const claims = payload.sessionId
    ? { roles: payload.roles, sid: payload.sessionId }
    : { roles: payload.roles };
  return jwt.sign(claims, env.JWT_ACCESS_SECRET, options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as jwt.JwtPayload;
  return {
    userId: String(decoded.sub),
    roles: (decoded.roles ?? []) as UserRole[],
    sessionId: typeof decoded.sid === "string" ? decoded.sid : undefined,
  };
}

export function signRefreshToken(userId: string, jti: string): string {
  const options: SignOptions = {
    subject: userId,
    jwtid: jti,
    expiresIn: `${env.REFRESH_TOKEN_TTL_DAYS}d` as SignOptions["expiresIn"],
  };
  return jwt.sign({}, env.JWT_REFRESH_SECRET, options);
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as jwt.JwtPayload;
  return { userId: String(decoded.sub), jti: String(decoded.jti) };
}
