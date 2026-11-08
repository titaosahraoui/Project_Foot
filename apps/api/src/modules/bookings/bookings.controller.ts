import type { Request, Response } from "express";
import {
  cancelBookingSchema,
  confirmBookingSchema,
  createBookingSchema,
  declineBookingSchema,
  disputeBookingOutcomeSchema,
  listBookingsQuerySchema,
  reportBookingOutcomeSchema,
  updateBookingPaymentStatusSchema,
} from "@footconnect/shared";
import { HttpError } from "../../middleware/error-handler";
import * as service from "./bookings.service";

export async function createBookingHandler(req: Request, res: Response): Promise<void> {
  const idempotencyKey =
    req.header("idempotency-key") || req.header("Idempotency-Key");
  if (!idempotencyKey || typeof idempotencyKey !== "string" || !idempotencyKey.trim()) {
    throw new HttpError(400, "Idempotency-Key header is required", "VALIDATION_ERROR");
  }

  const input = createBookingSchema.parse(req.body);
  const result = await service.createBooking(
    req.userId!,
    input,
    idempotencyKey.trim(),
  );
  res.status(201).json(result);
}

export async function getBookingHandler(req: Request, res: Response): Promise<void> {
  const booking = await service.getBookingById(req.params.id!, req.userId);
  res.json(booking);
}

export async function listBookingsHandler(req: Request, res: Response): Promise<void> {
  const query = listBookingsQuerySchema.parse(req.query);
  const result = await service.listBookings(query, req.userId);
  res.json(result);
}

export async function getMyBookingsHandler(req: Request, res: Response): Promise<void> {
  const query = listBookingsQuerySchema.parse({
    ...req.query,
    role: "organizer",
  });
  const result = await service.listBookings(query, req.userId);
  res.json(result);
}

export async function getOwnerBookingsHandler(req: Request, res: Response): Promise<void> {
  const query = listBookingsQuerySchema.parse({
    ...req.query,
    role: "owner",
  });
  const result = await service.listBookings(query, req.userId);
  res.json(result);
}

export async function getOwnerActionsHandler(req: Request, res: Response): Promise<void> {
  const result = await service.getOwnerActions(req.userId!, new Date());
  res.json(result);
}

export async function confirmBookingHandler(req: Request, res: Response): Promise<void> {
  const idempotencyKey =
    req.header("idempotency-key") || req.header("Idempotency-Key");
  if (!idempotencyKey || typeof idempotencyKey !== "string" || !idempotencyKey.trim()) {
    throw new HttpError(400, "Idempotency-Key header is required", "VALIDATION_ERROR");
  }

  const input = confirmBookingSchema.parse(req.body ?? {});
  const result = await service.confirmBooking(
    req.userId!,
    req.params.id!,
    new Date(),
    input,
  );
  res.json(result);
}

export async function declineBookingHandler(req: Request, res: Response): Promise<void> {
  const idempotencyKey =
    req.header("idempotency-key") || req.header("Idempotency-Key");
  if (!idempotencyKey || typeof idempotencyKey !== "string" || !idempotencyKey.trim()) {
    throw new HttpError(400, "Idempotency-Key header is required", "VALIDATION_ERROR");
  }

  const input = declineBookingSchema.parse(req.body ?? {});
  const result = await service.declineBooking(
    req.userId!,
    req.params.id!,
    new Date(),
    input,
  );
  res.json(result);
}

export async function cancelBookingHandler(req: Request, res: Response): Promise<void> {
  const input = cancelBookingSchema.parse(req.body ?? {});
  const result = await service.cancelBooking(
    req.userId!,
    req.params.id!,
    input,
    new Date(),
  );
  res.json(result);
}

export async function updateBookingPaymentStatusHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = updateBookingPaymentStatusSchema.parse(req.body);
  const result = await service.updateBookingPaymentStatus(
    req.userId!,
    req.params.id!,
    input,
  );
  res.json(result);
}

export async function reportBookingOutcomeHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = reportBookingOutcomeSchema.parse(req.body);
  const result = await service.reportBookingOutcome(
    req.userId!,
    req.params.id!,
    input,
    new Date(),
  );
  res.status(201).json(result);
}

export async function getBookingOutcomeReportHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const result = await service.getBookingOutcomeReport(req.params.id!);
  if (!result) {
    throw new HttpError(404, "Outcome report not found", "NOT_FOUND");
  }
  res.json(result);
}

export async function acceptTeamOutcomeHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const result = await service.acceptTeamOutcome(
    req.userId!,
    req.params.id!,
    new Date(),
  );
  res.json(result);
}

export async function disputeTeamOutcomeHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = disputeBookingOutcomeSchema.parse(req.body);
  const result = await service.disputeTeamOutcome(
    req.userId!,
    req.params.id!,
    input.reason,
    new Date(),
  );
  res.json(result);
}

export async function getTeamOutcomeHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const result = await service.getTeamOutcome(req.params.id!);
  res.json(result);
}

export async function getTeamReliabilityHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const teamId = req.params.teamId ?? req.params.id;
  if (!teamId) {
    throw new HttpError(400, "Team ID is required", "VALIDATION_ERROR");
  }
  const result = await service.getTeamReliabilitySummary(teamId);
  res.json(result);
}

export async function getViewerActionQueueHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const result = await service.getViewerActionQueue(
    req.userId!,
    req.userRoles ?? [],
    new Date(),
  );
  res.json(result);
}
