import { teamCodeInputSchema } from "@footconnect/shared";
import type { Request, Response } from "express";
import * as service from "./team-link.service";

export async function getLinkHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.getLink(req.params.id!, req.userId!));
}

export async function createLinkHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.createLink(req.params.id!, req.userId!));
}

export async function resetLinkHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.createLink(req.params.id!, req.userId!, { reset: true }));
}

export async function lookUpCodeHandler(req: Request, res: Response): Promise<void> {
  const { code } = teamCodeInputSchema.parse(req.body);
  res.json(await service.lookUpCode(req.userId!, code));
}

export async function joinHandler(req: Request, res: Response): Promise<void> {
  const { code } = teamCodeInputSchema.parse(req.body);
  res.json(await service.joinWithCode(req.userId!, code));
}
