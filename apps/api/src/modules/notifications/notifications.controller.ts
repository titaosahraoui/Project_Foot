import type { Request, Response } from "express";
import * as service from "./notifications.service";

// ---------------------------------------------------------------------------
// Notifications Controller (M13-T01)
// ---------------------------------------------------------------------------

export async function listNotifications(
  req: Request,
  res: Response,
): Promise<void> {
  const userId = req.userId!;
  const result = await service.getNotifications(userId, req.query);
  res.status(200).json(result);
}

export async function markRead(
  req: Request,
  res: Response,
): Promise<void> {
  const userId = req.userId!;
  const id = req.params.id!;
  const result = await service.markNotificationRead(userId, id);
  res.status(200).json(result);
}

export async function markAllRead(
  req: Request,
  res: Response,
): Promise<void> {
  const userId = req.userId!;
  const result = await service.markAllNotificationsRead(userId);
  res.status(200).json(result);
}
