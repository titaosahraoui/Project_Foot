import type { Request, Response } from "express";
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
