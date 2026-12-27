import type { Request, Response } from "express";
import {
  addPasswordSchema,
  connectAppleSchema,
  connectGoogleSchema,
  signInMethodSchema,
} from "@footconnect/shared";
import * as service from "./my-sign-in-methods.service";

export async function getMySignInMethodsHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.getMySignInMethods(req.userId!));
}

export async function connectGoogleHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.connect(req.userId!, "GOOGLE", connectGoogleSchema.parse(req.body)));
}

export async function connectAppleHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.connect(req.userId!, "APPLE", connectAppleSchema.parse(req.body)));
}

export async function addPasswordHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.addPassword(req.userId!, addPasswordSchema.parse(req.body)));
}

export async function removeMethodHandler(req: Request, res: Response): Promise<void> {
  const method = signInMethodSchema.parse(req.params.method);
  res.json(await service.removeMethod(req.userId!, req.sessionId!, method));
}
