import type { Request, Response } from "express";
import { z } from "zod";
import { createPitchOwnerSchema } from "@footconnect/shared";
import * as service from "./pitch-owners.service";

export async function createPitchOwnerHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = createPitchOwnerSchema.parse(req.body);
  const result = await service.createPitchOwner(input);
  res.status(201).json(result);
}

export async function listPitchOwnersHandler(_req: Request, res: Response): Promise<void> {
  res.json(await service.listPitchOwners());
}

export async function resetPitchOwnerPasswordHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
  res.json(await service.resetPitchOwnerPassword(id));
}
