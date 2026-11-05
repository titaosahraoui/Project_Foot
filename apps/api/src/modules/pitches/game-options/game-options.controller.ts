import type { Request, Response } from "express";
import {
  createGameOptionSchema,
  updateGameOptionSchema,
} from "@footconnect/shared";
import * as service from "./game-options.service";

export async function listGameOptionsHandler(req: Request, res: Response): Promise<void> {
  const options = await service.listGameOptions(req.userId!, req.params.id!);
  res.json(options);
}

export async function createGameOptionHandler(req: Request, res: Response): Promise<void> {
  const input = createGameOptionSchema.parse(req.body);
  const option = await service.createGameOption(req.userId!, req.params.id!, input);
  res.status(201).json(option);
}

export async function updateGameOptionHandler(req: Request, res: Response): Promise<void> {
  const input = updateGameOptionSchema.parse(req.body);
  const option = await service.updateGameOption(req.userId!, req.params.id!, req.params.optionId!, input);
  res.json(option);
}
