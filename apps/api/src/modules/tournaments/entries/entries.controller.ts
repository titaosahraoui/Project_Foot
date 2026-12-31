import type { Request, Response } from "express";
import {
  askToEnterTournamentSchema,
  removeTournamentEntrySchema,
  updateEntryFeePaymentSchema,
  withdrawTournamentEntrySchema,
} from "@footconnect/shared";
import { requireKey } from "../tournaments.controller";
import * as service from "./entries.service";

export async function checkEntryHandler(req: Request, res: Response): Promise<void> {
  const { teamId } = askToEnterTournamentSchema.parse(req.query);
  res.json(await service.checkEntry(req.userId!, req.params.id!, teamId));
}

export async function askToEnterHandler(req: Request, res: Response): Promise<void> {
  const key = requireKey(req);
  const { teamId } = askToEnterTournamentSchema.parse(req.body);
  res.status(201).json(await service.askToEnter(req.userId!, req.params.id!, teamId, key));
}

export async function listEntriesHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.listEntries(req.userId!, req.params.id!));
}

export async function acceptEntryHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.acceptEntry(req.userId!, req.params.id!, req.params.entryId!, requireKey(req)));
}

export async function declineEntryHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.declineEntry(req.userId!, req.params.id!, req.params.entryId!, requireKey(req)));
}

export async function withdrawEntryHandler(req: Request, res: Response): Promise<void> {
  const key = requireKey(req);
  const input = withdrawTournamentEntrySchema.parse(req.body);
  res.json(await service.withdrawEntry(req.userId!, req.params.id!, req.params.entryId!, input, key));
}

export async function removeEntryHandler(req: Request, res: Response): Promise<void> {
  const key = requireKey(req);
  const input = removeTournamentEntrySchema.parse(req.body);
  res.json(await service.removeEntry(req.userId!, req.params.id!, req.params.entryId!, input, key));
}

export async function updateEntryFeePaymentHandler(req: Request, res: Response): Promise<void> {
  const input = updateEntryFeePaymentSchema.parse(req.body);
  res.json(await service.updateEntryFeePayment(req.userId!, req.params.id!, req.params.entryId!, input));
}
