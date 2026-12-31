import type { Request, Response } from "express";
import {
  cancelTournamentSchema,
  checkTournamentScheduleSchema,
  proposeTournamentScheduleSchema,
  publishTournamentSchema,
  updateTournamentPricePaymentSchema,
  updateTournamentSchema,
} from "@footconnect/shared";
import { HttpError } from "../../middleware/error-handler";
import * as service from "./tournaments.service";

export function requireKey(req: Request): string {
  const key = req.header("Idempotency-Key")?.trim();
  if (!key) throw new HttpError(400, "Idempotency-Key header is required", "VALIDATION_ERROR");
  return key;
}

export async function proposeTournamentScheduleHandler(req: Request, res: Response): Promise<void> {
  const input = proposeTournamentScheduleSchema.parse(req.body);
  res.json(await service.proposeTournamentSchedule(req.userId!, input));
}

export async function checkTournamentScheduleHandler(req: Request, res: Response): Promise<void> {
  const input = checkTournamentScheduleSchema.parse(req.body);
  res.json(await service.checkTournamentSchedule(req.userId!, input));
}

export async function publishTournamentHandler(req: Request, res: Response): Promise<void> {
  const key = requireKey(req);
  const input = publishTournamentSchema.parse(req.body);
  res.status(201).json(await service.publishTournament(req.userId!, input, key));
}

export async function listHostedTournamentsHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.listHostedTournaments(req.userId!));
}

export async function getTournamentHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.getTournament(req.userId!, req.params.id!));
}

export async function cancelTournamentHandler(req: Request, res: Response): Promise<void> {
  const key = requireKey(req);
  const input = cancelTournamentSchema.parse(req.body);
  res.json(await service.cancelTournament(req.userId!, req.params.id!, input, key));
}

export async function updateTournamentHandler(req: Request, res: Response): Promise<void> {
  const input = updateTournamentSchema.parse(req.body);
  res.json(await service.updateTournament(req.userId!, req.params.id!, input));
}

export async function updatePricePaymentHandler(req: Request, res: Response): Promise<void> {
  const input = updateTournamentPricePaymentSchema.parse(req.body);
  res.json(await service.updatePricePayment(req.userId!, req.params.id!, input));
}

export async function drawTournamentHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.drawTournament(req.userId!, req.params.id!, requireKey(req)));
}
