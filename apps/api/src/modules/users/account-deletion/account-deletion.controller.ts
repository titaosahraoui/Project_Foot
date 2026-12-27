import type { Request, Response } from "express";
import { deleteAccountSchema } from "@footconnect/shared";
import * as service from "./account-deletion.service";

export async function deleteMyAccount(req: Request, res: Response): Promise<void> {
  const input = deleteAccountSchema.parse(req.body);
  await service.deleteOwnAccount(req.userId!, input);
  res.status(204).end();
}
