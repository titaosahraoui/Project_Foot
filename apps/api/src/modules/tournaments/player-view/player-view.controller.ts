import type { Request, Response } from "express";
import { tournamentsWonQuerySchema } from "@footconnect/shared";
import * as service from "./player-view.service";

export async function listPlayerTournamentsHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.listPlayerTournaments(req.userId!));
}

export async function listTournamentsWonHandler(req: Request, res: Response): Promise<void> {
  const { teamId } = tournamentsWonQuerySchema.parse(req.query);
  res.json(await service.listTournamentsWon(teamId));
}

export async function getPlayerTournamentHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.getPlayerTournament(req.userId!, req.params.id!));
}
