import type { Request, Response } from "express";
import { tournamentScoreInputSchema } from "@footconnect/shared";
import { requireKey } from "../tournaments.controller";
import * as service from "./scores.service";

export async function enterScoreHandler(req: Request, res: Response): Promise<void> {
  const key = requireKey(req);
  const input = tournamentScoreInputSchema.parse(req.body);
  res.json(await service.enterScore(req.userId!, req.params.id!, req.params.tournamentMatchId!, input, key));
}
