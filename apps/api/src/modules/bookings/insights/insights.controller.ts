import type { Request, Response } from "express";
import { insightsBookingsQuerySchema, insightsQuerySchema } from "@footconnect/shared";
import * as service from "./insights.service";

export async function getInsightsHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.getInsights(req.userId!, insightsQuerySchema.parse(req.query)));
}

export async function listInsightsBookingsHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.listInsightsBookings(req.userId!, insightsBookingsQuerySchema.parse(req.query)));
}
