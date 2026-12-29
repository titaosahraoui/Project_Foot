import type { Request, Response } from "express";
import {
  createDirectBookingSchema,
  listDirectBookingsQuerySchema,
  updateDirectBookingPaymentSchema,
  updateDirectBookingSchema,
} from "@footconnect/shared";
import { HttpError } from "../../../middleware/error-handler";
import * as service from "./direct-bookings.service";

export async function createDirectBookingHandler(req: Request, res: Response): Promise<void> {
  const key = req.header("Idempotency-Key")?.trim();
  if (!key) throw new HttpError(400, "Idempotency-Key header is required", "VALIDATION_ERROR");
  const input = createDirectBookingSchema.parse(req.body);
  res.status(201).json(await service.createDirectBooking(req.userId!, input, key));
}

export async function listDirectBookingsHandler(req: Request, res: Response): Promise<void> {
  const query = listDirectBookingsQuerySchema.parse(req.query);
  res.json(await service.listDirectBookings(req.userId!, query));
}

export async function getDirectBookingHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.getDirectBooking(req.userId!, req.params.id!));
}

export async function updateDirectBookingHandler(req: Request, res: Response): Promise<void> {
  const input = updateDirectBookingSchema.parse(req.body);
  res.json(await service.updateDirectBooking(req.userId!, req.params.id!, input));
}

export async function cancelDirectBookingHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.cancelDirectBooking(req.userId!, req.params.id!));
}

export async function directBookingDidNotComeHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.markDirectBookingDidNotCome(req.userId!, req.params.id!));
}

export async function updateDirectBookingPaymentHandler(req: Request, res: Response): Promise<void> {
  const input = updateDirectBookingPaymentSchema.parse(req.body);
  res.json(await service.updateDirectBookingPayment(req.userId!, req.params.id!, input));
}
