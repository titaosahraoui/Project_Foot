import type { Request, Response } from "express";
import * as service from "./cities.service";

export function getOpenCitiesHandler(_req: Request, res: Response): void {
  res.json(service.getOpenCities());
}
