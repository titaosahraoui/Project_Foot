import { z } from "zod";
import { paginationQuerySchema } from "./common";

// ---------------------------------------------------------------------------
// Notification Entity Schema & DTO
// ---------------------------------------------------------------------------

export const notificationSchema = z.object({
  id: z.string().uuid(),
  recipientUserId: z.string().uuid(),
  type: z.string().min(1).max(100),
  title: z.string().min(1).max(200),
  body: z.string().min(1).max(1000),
  resourceType: z.string().max(100).nullable().optional(),
  resourceId: z.string().max(100).nullable().optional(),
  eventKey: z.string().min(1).max(255),
  readAt: z.union([z.string().datetime({ offset: true }), z.string(), z.date()]).nullable(),
  createdAt: z.union([z.string().datetime({ offset: true }), z.string(), z.date()]),
});
export type NotificationDto = z.infer<typeof notificationSchema>;
export type Notification = NotificationDto;

// ---------------------------------------------------------------------------
// Query & Pagination Schemas
// ---------------------------------------------------------------------------

export const listNotificationsQuerySchema = paginationQuerySchema.extend({
  unread: z
    .union([
      z.boolean(),
      z.enum(["true", "false"]).transform((v) => v === "true"),
    ])
    .optional(),
});
export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;

export const paginatedNotificationsSchema = z.object({
  items: z.array(notificationSchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  unreadCount: z.number().int().nonnegative(),
});
export type PaginatedNotifications = z.infer<typeof paginatedNotificationsSchema>;

// ---------------------------------------------------------------------------
// Action & Mutation Input Schemas
// ---------------------------------------------------------------------------

export const createNotificationInputSchema = z.object({
  recipientUserId: z.string().uuid(),
  type: z.string().min(1).max(100),
  title: z.string().min(1).max(200),
  body: z.string().min(1).max(1000),
  resourceType: z.string().max(100).nullable().optional(),
  resourceId: z.string().max(100).nullable().optional(),
  eventKey: z.string().min(1).max(255),
});
export type CreateNotificationInput = z.infer<typeof createNotificationInputSchema>;

export const markAllNotificationsReadResultSchema = z.object({
  updatedCount: z.number().int().nonnegative(),
});
export type MarkAllNotificationsReadResult = z.infer<typeof markAllNotificationsReadResultSchema>;
