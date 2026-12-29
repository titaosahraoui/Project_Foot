import type { Request, Response } from "express";
import {
  checkExtendWeeklyBookingSchema,
  checkWeeklyBookingSchema,
  createWeeklyBookingSchema,
  extendWeeklyBookingSchema,
  updateWeeklyBookingSchema,
} from "@footconnect/shared";
import { HttpError } from "../../../middleware/error-handler";
import * as service from "./weekly-bookings.service";

function requireKey(req: Request): string {
  const key = req.header("Idempotency-Key")?.trim();
  if (!key) throw new HttpError(400, "Idempotency-Key header is required", "VALIDATION_ERROR");
  return key;
}

export async function checkWeeklyBookingHandler(req: Request, res: Response): Promise<void> {
  const input = checkWeeklyBookingSchema.parse(req.body);
  res.json(await service.checkWeeklyBooking(req.userId!, input));
}

export async function createWeeklyBookingHandler(req: Request, res: Response): Promise<void> {
  const key = requireKey(req);
  const input = createWeeklyBookingSchema.parse(req.body);
  res.status(201).json(await service.createWeeklyBooking(req.userId!, input, key));
}

export async function getEndingWeeklyBookingsHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.getEndingWeeklyBookings(req.userId!));
}

export async function getWeeklyBookingHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.getWeeklyBooking(req.userId!, req.params.id!));
}

export async function updateWeeklyBookingHandler(req: Request, res: Response): Promise<void> {
  const input = updateWeeklyBookingSchema.parse(req.body);
  res.json(await service.updateWeeklyBooking(req.userId!, req.params.id!, input));
}

export async function checkExtendWeeklyBookingHandler(req: Request, res: Response): Promise<void> {
  const input = checkExtendWeeklyBookingSchema.parse(req.body);
  res.json(await service.checkExtendWeeklyBooking(req.userId!, req.params.id!, input));
}

export async function extendWeeklyBookingHandler(req: Request, res: Response): Promise<void> {
  const key = requireKey(req);
  const input = extendWeeklyBookingSchema.parse(req.body);
  res.json(await service.extendWeeklyBooking(req.userId!, req.params.id!, input, key));
}

export async function stopWeeklyBookingHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.stopWeeklyBooking(req.userId!, req.params.id!, requireKey(req)));
}
