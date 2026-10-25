import {
  createNotificationInputSchema,
  listNotificationsQuerySchema,
  type CreateNotificationInput,
  type ListNotificationsQuery,
  type MarkAllNotificationsReadResult,
  type NotificationDto,
  type PaginatedNotifications,
} from "@footconnect/shared";
import type { RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import * as repo from "./notifications.repository";

// ---------------------------------------------------------------------------
// Notifications Service (M13-T01)
// ---------------------------------------------------------------------------

function toDto(record: {
  id: string;
  recipientUserId: string;
  type: string;
  title: string;
  body: string;
  resourceType: string | null;
  resourceId: string | null;
  eventKey: string;
  readAt: Date | null;
  createdAt: Date;
}): NotificationDto {
  return {
    id: record.id,
    recipientUserId: record.recipientUserId,
    type: record.type,
    title: record.title,
    body: record.body,
    resourceType: record.resourceType,
    resourceId: record.resourceId,
    eventKey: record.eventKey,
    readAt: record.readAt,
    createdAt: record.createdAt,
  };
}

/**
 * Creates a notification or returns the existing notification for the same eventKey.
 * Idempotent: repeated calls for the same (recipientUserId, eventKey) return the existing notification.
 */
export async function createNotification(
  input: CreateNotificationInput,
  tx?: RepositoryContext,
): Promise<NotificationDto> {
  const validated = createNotificationInputSchema.parse(input);
  const notification = await repo.createOrGetNotification(validated, tx);
  return toDto(notification);
}

/**
 * Returns paginated notifications for the authenticated user, optionally filtered by unread state.
 * Only the recipient can view their own notifications.
 */
export async function getNotifications(
  actorUserId: string,
  query?: Partial<ListNotificationsQuery>,
  tx?: RepositoryContext,
): Promise<PaginatedNotifications> {
  const parsed = listNotificationsQuerySchema.parse(query ?? {});
  const { items, total, unreadCount } = await repo.findNotifications(
    {
      recipientUserId: actorUserId,
      unread: parsed.unread,
      page: parsed.page,
      pageSize: parsed.pageSize,
    },
    tx,
  );

  return {
    items: items.map(toDto),
    page: parsed.page,
    pageSize: parsed.pageSize,
    total,
    unreadCount,
  };
}

/**
 * Marks a single notification as read.
 * Enforces ownership: only the recipient user can mark their notification as read.
 */
export async function markNotificationRead(
  actorUserId: string,
  notificationId: string,
  tx?: RepositoryContext,
): Promise<NotificationDto> {
  const notification = await repo.findNotificationById(notificationId, tx);
  if (!notification) {
    throw new HttpError(404, "Notification not found");
  }

  if (notification.recipientUserId !== actorUserId) {
    throw new HttpError(403, "Forbidden: you can only update your own notifications");
  }

  if (notification.readAt !== null) {
    return toDto(notification);
  }

  const updated = await repo.markNotificationRead(notificationId, new Date(), tx);
  return toDto(updated);
}

/**
 * Marks all unread notifications as read for the authenticated recipient user.
 */
export async function markAllNotificationsRead(
  actorUserId: string,
  tx?: RepositoryContext,
): Promise<MarkAllNotificationsReadResult> {
  return repo.markAllNotificationsRead(actorUserId, new Date(), tx);
}
