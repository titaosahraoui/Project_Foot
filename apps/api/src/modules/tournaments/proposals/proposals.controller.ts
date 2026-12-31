import type { Request, Response } from "express";
import {
  confirmTournamentOfferSchema,
  declineTournamentProposalSchema,
  offerTournamentSchema,
  proposeTournamentSchema,
  refuseTournamentProposalSchema,
} from "@footconnect/shared";
import { requireKey } from "../tournaments.controller";
import * as service from "./proposals.service";

export async function getHostingHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.getHosting(req.userId!));
}

export async function proposeTournamentHandler(req: Request, res: Response): Promise<void> {
  const key = requireKey(req);
  const input = proposeTournamentSchema.parse(req.body);
  res.status(201).json(await service.proposeTournament(req.userId!, input, key));
}

export async function getProposalHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.getProposal(req.userId!, req.params.id!));
}

export async function listProposalsHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.listProposals(req.userId!));
}

export async function declineProposalHandler(req: Request, res: Response): Promise<void> {
  const key = requireKey(req);
  const input = declineTournamentProposalSchema.parse(req.body);
  res.json(await service.declineProposal(req.userId!, req.params.id!, input, key));
}

export async function offerTournamentHandler(req: Request, res: Response): Promise<void> {
  const key = requireKey(req);
  const input = offerTournamentSchema.parse(req.body);
  res.json(await service.offerTournament(req.userId!, req.params.id!, input, key));
}

export async function withdrawOfferHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.withdrawOffer(req.userId!, req.params.id!, requireKey(req)));
}

export async function refuseProposalHandler(req: Request, res: Response): Promise<void> {
  const key = requireKey(req);
  const input = refuseTournamentProposalSchema.parse(req.body);
  res.json(await service.refuseProposal(req.userId!, req.params.id!, input, key));
}

export async function confirmOfferHandler(req: Request, res: Response): Promise<void> {
  const key = requireKey(req);
  const input = confirmTournamentOfferSchema.parse(req.body);
  res.json(await service.confirmOffer(req.userId!, req.params.id!, input, key));
}
