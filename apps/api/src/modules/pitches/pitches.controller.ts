import type { Request, Response } from "express";
import {
  availableSlotQuerySchema,
  createGameOptionSchema,
  createPitchBlockSchema,
  createPitchSchema,
  createPitchSlotSchema,
  pitchQuerySchema,
  setPitchAvailabilityRulesSchema,
  updateGameOptionSchema,
  updatePitchSchema,
} from "@footconnect/shared";
import { z } from "zod";
import * as service from "./pitches.service";

export async function createPitchHandler(req: Request, res: Response): Promise<void> {
  const input = createPitchSchema.parse(req.body);
  const pitch = await service.createPitch(req.userId!, input);
  res.status(201).json(pitch);
}

export async function searchPitchesHandler(req: Request, res: Response): Promise<void> {
  const query = pitchQuerySchema.parse(req.query);
  const pitches = await service.searchPitches(query);
  res.json(pitches);
}

export async function getMyPitchesHandler(req: Request, res: Response): Promise<void> {
  const pitches = await service.getMyPitches(req.userId!);
  res.json(pitches);
}

export async function getPitchHandler(req: Request, res: Response): Promise<void> {
  const pitch = await service.getPitch(req.params.id!);
  res.json(pitch);
}

export async function updatePitchHandler(req: Request, res: Response): Promise<void> {
  const input = updatePitchSchema.parse(req.body);
  const pitch = await service.updatePitch(req.userId!, req.params.id!, input);
  res.json(pitch);
}

export async function getAvailabilityRulesHandler(req: Request, res: Response): Promise<void> {
  const rules = await service.getAvailabilityRules(req.params.id!);
  res.json(rules);
}

export async function setAvailabilityRulesHandler(req: Request, res: Response): Promise<void> {
  const { rules } = setPitchAvailabilityRulesSchema.parse(req.body);
  const updatedRules = await service.setAvailabilityRules(req.userId!, req.params.id!, rules);
  res.json(updatedRules);
}

export async function createPitchBlockHandler(req: Request, res: Response): Promise<void> {
  const input = createPitchBlockSchema.parse(req.body);
  const block = await service.createPitchBlock(req.userId!, req.params.id!, input);
  res.status(201).json(block);
}

export async function cancelPitchBlockHandler(req: Request, res: Response): Promise<void> {
  await service.cancelPitchBlock(req.userId!, req.params.id!, req.params.blockId!);
  res.status(204).send();
}

export async function getAvailableSlotsHandler(req: Request, res: Response): Promise<void> {
  const query = availableSlotQuerySchema.parse(req.query);
  const slots = await service.getAvailableSlots(req.params.id!, query);
  res.json(slots);
}

// Deprecated handlers for backwards compatibility
export async function getPitchSlotsHandler(req: Request, res: Response): Promise<void> {
  const slots = await service.getPitchSlots(req.params.id!);
  res.json(slots);
}

export async function createPitchSlotsHandler(req: Request, res: Response): Promise<void> {
  const slotsSchema = z.object({
    slots: z.array(createPitchSlotSchema),
  });
  const { slots } = slotsSchema.parse(req.body);
  const updatedSlots = await service.createPitchSlots(req.userId!, req.params.id!, slots);
  res.status(201).json(updatedSlots);
}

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
