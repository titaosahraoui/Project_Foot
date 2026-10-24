import type { Request, Response } from "express";
import {
  resolveDisputeInputSchema,
  resolveMatchResultDisputeInputSchema,
} from "@footconnect/shared";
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

export async function listMatchResultDisputesHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const statusParam = req.query.status;
  const status =
    statusParam === "OPEN" || statusParam === "RESOLVED"
      ? statusParam
      : undefined;

  const disputes = await service.listMatchResultDisputes({ status });
  res.json(disputes);
}

export async function resolveMatchResultDisputeHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = resolveMatchResultDisputeInputSchema.parse(req.body);
  const result = await service.resolveMatchResultDispute(
    req.userId!,
    req.params.id!,
    input,
  );
  res.json(result);
}
