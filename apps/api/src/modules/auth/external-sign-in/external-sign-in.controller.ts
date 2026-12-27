import type { SignInProvider } from "@prisma/client";
import type { Request, Response } from "express";
import { appleSignInSchema, googleSignInSchema, type AppleSignInDto, type GoogleSignInDto } from "@footconnect/shared";
import { limitPasswordAttempts } from "../../../middleware/rate-limit";
import * as service from "./external-sign-in.service";

export function getSignInMethodsHandler(_req: Request, res: Response): void {
  res.json(service.getSignInMethods());
}

export async function issueNonceHandler(_req: Request, res: Response): Promise<void> {
  res.status(201).json(await service.issueNonce());
}

async function signIn(provider: SignInProvider, input: GoogleSignInDto | AppleSignInDto, res: Response) {
  const identity = await service.identify(provider, input);
  // The address is in the token, where the route's own limit can't see it.
  if (input.password && identity.email) await limitPasswordAttempts(identity.email, res);
  res.json(await service.signIn(identity, input));
}

export async function googleSignInHandler(req: Request, res: Response): Promise<void> {
  await signIn("GOOGLE", googleSignInSchema.parse(req.body), res);
}

export async function appleSignInHandler(req: Request, res: Response): Promise<void> {
  await signIn("APPLE", appleSignInSchema.parse(req.body), res);
}
