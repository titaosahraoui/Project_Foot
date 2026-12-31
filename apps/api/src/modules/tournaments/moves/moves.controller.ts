import type { Request, Response } from "express";
import { moveTournamentMatchSchema } from "@footconnect/shared";
import { requireKey } from "../tournaments.controller";
import * as service from "./moves.service";

export async function moveMatchHandler(req: Request, res: Response): Promise<void> {
  const key = requireKey(req);
  const input = moveTournamentMatchSchema.parse(req.body);
  res.json(await service.moveMatch(req.userId!, req.params.id!, req.params.tournamentMatchId!, input, key));
}
