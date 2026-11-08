import type { Request, Response } from "express";
import { z } from "zod";
import {
  createPitchOwnerSchema,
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

export async function createPitchOwnerHandler(req: Request, res: Response): Promise<void> {
  const input = createPitchOwnerSchema.parse(req.body);
  res.status(201).json(await service.createPitchOwner(input));
}

export async function listPitchOwnersHandler(_req: Request, res: Response): Promise<void> {
  res.json(await service.listPitchOwners());
}

const pitchOwnerParamsSchema = z.object({ id: z.string().min(1) });

export async function resetPitchOwnerPasswordHandler(req: Request, res: Response): Promise<void> {
  const { id } = pitchOwnerParamsSchema.parse(req.params);
  res.json(await service.resetPitchOwnerPassword(id));
}
