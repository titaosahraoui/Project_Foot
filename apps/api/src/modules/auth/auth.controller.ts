import type { Request, Response } from "express";
import {
  changePasswordSchema,
  loginRequestSchema,
  logoutSchema,
  refreshSchema,
  registerRequestSchema,
} from "@footconnect/shared";
import { HttpError } from "../../middleware/error-handler";
import * as service from "./auth.service";

// Every app holds its own refresh token: it comes back in the response body and is sent
// back in the request body. The API never sets or reads a cookie.

export async function registerHandler(req: Request, res: Response): Promise<void> {
  const input = registerRequestSchema.parse(req.body);
  const result = await service.register(input);
  res.status(201).json(result);
}

export async function loginHandler(req: Request, res: Response): Promise<void> {
  const input = loginRequestSchema.parse(req.body);
  const result = await service.login(input);
  res.json(result);
}

export async function refreshHandler(req: Request, res: Response): Promise<void> {
  const body = refreshSchema.parse(req.body ?? {});
  if (!body.refreshToken) throw new HttpError(401, "No refresh token provided");

  const result = await service.refresh(body.refreshToken, body.surface);
  res.json(result);
}

export async function logoutHandler(req: Request, res: Response): Promise<void> {
  const body = logoutSchema.parse(req.body ?? {});
  await service.logout(body.refreshToken, body.pushToken);
  res.status(204).send();
}

export async function changePasswordHandler(req: Request, res: Response): Promise<void> {
  const input = changePasswordSchema.parse(req.body);
  const user = await service.changePassword(req.userId!, req.sessionId!, input);
  res.json(user);
}
