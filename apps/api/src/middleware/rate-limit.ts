import { randomUUID } from "node:crypto";
import { RATE_LIMITED_MESSAGE } from "@footconnect/shared";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { logger } from "../lib/logger";
import { redis } from "../lib/redis";
import { HttpError } from "./error-handler";

/** Sliding-window log in a Redis sorted set: counts this hit, returns hits in the window. */
async function hit(key: string, windowMs: number): Promise<number> {
  const now = Date.now();
  const results = await redis
    .multi()
    .zremrangebyscore(key, 0, now - windowMs)
    .zadd(key, now, `${now}-${randomUUID()}`)
    .zcard(key)
    .pexpire(key, windowMs)
    .exec();
  if (!results) throw new Error("Rate limit transaction aborted");
  const [err, count] = results[2]!;
  if (err) throw err;
  return count as number;
}

/**
 * Counts this request under each key and refuses it once one is over its limit.
 * Redis trouble fails open with a warning so an outage never locks everyone out.
 */
async function enforce(checks: { key: string; max: number }[], res: Response): Promise<void> {
  const windowMs = env.AUTH_RATE_LIMIT_WINDOW_SECONDS * 1000;
  try {
    const counts = await Promise.all(checks.map((c) => hit(c.key, windowMs)));
    if (counts.some((count, i) => count > checks[i]!.max)) {
      const retryAfter = env.AUTH_RATE_LIMIT_WINDOW_SECONDS;
      res.setHeader("Retry-After", String(retryAfter));
      throw new HttpError(429, RATE_LIMITED_MESSAGE, "RATE_LIMITED", {
        retryAfterSeconds: retryAfter,
      });
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    logger.warn({ err }, "Rate limit skipped: Redis unreachable");
  }
}

function limit(
  checks: { key: string; max: number }[],
  res: Response,
  next: NextFunction,
): Promise<void> {
  return enforce(checks, res).then(() => next(), next);
}

const emailCheck = (email: string) => ({
  key: `${env.RATE_LIMIT_KEY_PREFIX}:email:${email}`,
  max: env.AUTH_RATE_LIMIT_PER_EMAIL,
});

/** Limits auth endpoints per normalised email (when the body has one) and per client IP. */
export function authRateLimit(req: Request, res: Response, next: NextFunction): Promise<void> {
  const rawEmail: unknown = req.body?.email;
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  const checks = [
    { key: `${env.RATE_LIMIT_KEY_PREFIX}:ip:${req.ip}`, max: env.AUTH_RATE_LIMIT_PER_IP },
    ...(email ? [emailCheck(email)] : []),
  ];
  return limit(checks, res, next);
}

/**
 * Counts a password given for this address during a Google or Apple sign-in, together with the
 * attempts to sign in with it. Throws once there are too many.
 */
export function limitPasswordAttempts(email: string, res: Response): Promise<void> {
  return enforce([emailCheck(email)], res);
}

/**
 * Limits how often a signed-in account can be asked for its password, over every route that asks.
 * As many tries as signing in allows. Put it after the access token check.
 */
export function passwordRateLimit(req: Request, res: Response, next: NextFunction): Promise<void> {
  const key = `${env.RATE_LIMIT_KEY_PREFIX}:password:${req.userId}`;
  return limit([{ key, max: env.AUTH_RATE_LIMIT_PER_EMAIL }], res, next);
}

/**
 * Limits how often a Captain can look Players up by inviting them, over all their Teams, so emails
 * and Player codes can't be guessed. Put it after the access token check.
 */
export function inviteRateLimit(req: Request, res: Response, next: NextFunction): Promise<void> {
  const key = `${env.RATE_LIMIT_KEY_PREFIX}:invite:${req.userId}`;
  return limit([{ key, max: env.INVITE_RATE_LIMIT_PER_CAPTAIN }], res, next);
}

/**
 * Limits how many Team codes a Player can try, looking a Team up or joining it, so they can't be
 * guessed. Put it after the access token check.
 */
export function teamCodeRateLimit(req: Request, res: Response, next: NextFunction): Promise<void> {
  const key = `${env.RATE_LIMIT_KEY_PREFIX}:team-code:${req.userId}`;
  return limit([{ key, max: env.TEAM_CODE_RATE_LIMIT_PER_PLAYER }], res, next);
}
