import type { Request, Response } from "express";
import {
  type ClientSurface,
  changePasswordSchema,
  loginRequestSchema,
  refreshSchema,
  registerRequestSchema,
} from "@footconnect/shared";
import { env } from "../../config/env";
import { HttpError } from "../../middleware/error-handler";
import * as service from "./auth.service";

const REFRESH_COOKIE = "fc_refresh";
const COOKIE_PATH = "/api/v1/auth";

/** Only the web dashboard keeps its refresh token in a cookie; desktop and mobile read it from the body. */
function setRefreshCookie(res: Response, surface: ClientSurface, token: string): void {
  if (surface !== "web") return;
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: "lax",
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    path: COOKIE_PATH,
  });
}

export async function registerHandler(req: Request, res: Response): Promise<void> {
  const input = registerRequestSchema.parse(req.body);
  const result = await service.register(input);
  setRefreshCookie(res, input.surface, result.refreshToken!);
  res.status(201).json(result);
}

export async function loginHandler(req: Request, res: Response): Promise<void> {
  const input = loginRequestSchema.parse(req.body);
  const result = await service.login(input);
  setRefreshCookie(res, input.surface, result.refreshToken!);
  res.json(result);
}

export async function refreshHandler(req: Request, res: Response): Promise<void> {
  const body = refreshSchema.parse(req.body ?? {});
  // Web sends the refresh token via httpOnly cookie; desktop and mobile send it in the body.
  const token = (req.cookies?.[REFRESH_COOKIE] as string | undefined) ?? body.refreshToken;
  if (!token) throw new HttpError(401, "No refresh token provided");

  const result = await service.refresh(token, body.surface);
  setRefreshCookie(res, body.surface, result.refreshToken!);
  res.json(result);
}

export async function logoutHandler(req: Request, res: Response): Promise<void> {
  const token =
    (req.cookies?.[REFRESH_COOKIE] as string | undefined) ??
    (req.body?.refreshToken as string | undefined);
  await service.logout(token);
  res.clearCookie(REFRESH_COOKIE, { path: COOKIE_PATH });
  res.status(204).send();
}

export async function changePasswordHandler(req: Request, res: Response): Promise<void> {
  const input = changePasswordSchema.parse(req.body);
  const user = await service.changePassword(req.userId!, req.sessionId!, input);
  res.json(user);
}
