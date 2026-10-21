import type { Request, Response } from "express";
import { resolveDisputeInputSchema } from "@footconnect/shared";
import * as service from "./admin.service";

export async function listBookingOutcomeDisputesHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const statusParam = req.query.status;
  const status =
    statusParam === "OPEN" || statusParam === "RESOLVED"
      ? statusParam
      : undefined;

  const disputes = await service.listBookingOutcomeDisputes({ status });
  res.json(disputes);
}

export async function resolveBookingOutcomeDisputeHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = resolveDisputeInputSchema.parse(req.body);
  const result = await service.resolveBookingOutcomeDispute(
    req.userId!,
    req.params.id!,
    input,
  );
  res.json(result);
}
