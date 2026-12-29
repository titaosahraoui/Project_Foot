import type { Request, Response } from "express";
import {
  registerPushDeviceSchema,
  removePushDeviceSchema,
  updatePushSwitchesSchema,
} from "@footconnect/shared";
import * as service from "./push.service";

export async function registerDeviceHandler(req: Request, res: Response): Promise<void> {
  const input = registerPushDeviceSchema.parse(req.body);
  await service.registerDevice(req.userId!, req.sessionId!, input);
  res.status(204).send();
}

export async function removeDeviceHandler(req: Request, res: Response): Promise<void> {
  const { token } = removePushDeviceSchema.parse(req.body);
  await service.removeDevice(req.userId!, token);
  res.status(204).send();
}

export async function getSettingsHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.getPushSettings(req.userId!));
}

export async function updateSwitchesHandler(req: Request, res: Response): Promise<void> {
  const input = updatePushSwitchesSchema.parse(req.body);
  res.json(await service.updatePushSwitches(req.userId!, input));
}
