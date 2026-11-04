import type { Request, Response } from "express";
import { listMatchesQuerySchema, submitMatchLineupSchema } from "@footconnect/shared";
import { HttpError } from "../../middleware/error-handler";
import * as service from "./matches.service";

export async function getMatchByBookingHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const bookingId = req.params.bookingId!;
  const match = await service.getMatchByBookingId(bookingId);
  if (!match) {
    throw new HttpError(404, "Match not found for booking", "NOT_FOUND");
  }
  res.json(match);
}

export async function getMatchHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const id = req.params.id!;
  const userId = req.userId!;
  const userRoles = req.userRoles ?? [];
  const match = await service.getMatchDetail(userId, userRoles, id);
  res.json(match);
}

export async function getMyMatchesHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const userId = req.userId!;
  const query = listMatchesQuerySchema.parse(req.query);
  const result = await service.getMyMatches(userId, query);
  res.json(result);
}

export async function getOwnerMatchesHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const userId = req.userId!;
  const userRoles = req.userRoles ?? [];
  const query = listMatchesQuerySchema.parse(req.query);
  const result = await service.getOwnerMatches(userId, userRoles, query);
  res.json(result);
}

export async function getMatchLineupsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const matchId = req.params.id!;
  const userId = req.userId!;
  const userRoles = req.userRoles ?? [];
  const result = await service.getMatchLineupsView(userId, userRoles, matchId);
  res.json(result);
}

export async function putMatchLineupHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const matchId = req.params.id!;
  const teamId = req.params.teamId!;
  const actorId = req.userId!;
  const actorRoles = req.userRoles ?? [];

  const isReplaceQuery = req.query.replace === "true" || req.query.replace === "1";
  const parsed = submitMatchLineupSchema.parse({
    ...req.body,
    ...(isReplaceQuery ? { replace: true } : {}),
  });

  const snapshot = await service.submitMatchLineup(
    actorId,
    matchId,
    teamId,
    parsed,
    {
      isReplacement: parsed.replace,
      reason: parsed.reason,
      actorRoles,
    },
  );

  res.json(snapshot);
}

export async function submitResultHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const matchId = req.params.id!;
  const actorId = req.userId!;
  const idempotencyKey =
    (req.header('x-idempotency-key') || req.header('idempotency-key')) ?? undefined;

  const result = await service.submitResult(
    actorId,
    matchId,
    req.body,
    idempotencyKey,
  );
  res.json(result);
}

export async function getMatchResultStatusHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const matchId = req.params.id!;
  const actorId = req.userId ?? null;

  const result = await service.getMatchResultViewerState(actorId, matchId, undefined, req.userRoles ?? []);
  res.json(result);
}

export async function disputeMatchResultHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const matchId = req.params.id!;
  const actorId = req.userId!;

  const result = await service.disputeMatchResult(
    actorId,
    matchId,
    req.body,
  );
  res.json(result);
}
