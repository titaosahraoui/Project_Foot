import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import type { RepositoryContext } from "../../lib/transaction";
import type { CreateNotificationInput } from "@footconnect/shared";

// ---------------------------------------------------------------------------
// Notifications Repository (M13-T01)
// ---------------------------------------------------------------------------

export async function createOrGetNotification(
  data: CreateNotificationInput,
  db: RepositoryContext = prisma,
) {
  try {
    return await db.notification.upsert({
      where: {
        recipientUserId_eventKey: {
          recipientUserId: data.recipientUserId,
          eventKey: data.eventKey,
        },
      },
      update: {}, // idempotent: do not mutate if existing
      create: {
        recipientUserId: data.recipientUserId,
        type: data.type,
        title: data.title,
        body: data.body,
        resourceType: data.resourceType ?? null,
        resourceId: data.resourceId ?? null,
        eventKey: data.eventKey,
      },
    });
  } catch (err: any) {
    if (err?.code === "P2002") {
      return db.notification.findUniqueOrThrow({
        where: {
          recipientUserId_eventKey: {
            recipientUserId: data.recipientUserId,
            eventKey: data.eventKey,
          },
        },
      });
    }
    throw err;
  }
}

export async function findNotificationById(
  id: string,
  db: RepositoryContext = prisma,
) {
  return db.notification.findUnique({
    where: { id },
  });
}

export async function findNotifications(
  params: {
    recipientUserId: string;
    unread?: boolean;
    page: number;
    pageSize: number;
  },
  db: RepositoryContext = prisma,
) {
  const where: Prisma.NotificationWhereInput = {
    recipientUserId: params.recipientUserId,
  };

  if (params.unread === true) {
    where.readAt = null;
  } else if (params.unread === false) {
    where.readAt = { not: null };
  }

  const skip = (params.page - 1) * params.pageSize;
  const take = params.pageSize;

  const [items, total, unreadCount] = await Promise.all([
    db.notification.findMany({
      where,
      orderBy: [
        { createdAt: "desc" },
        { id: "desc" },
      ],
      skip,
      take,
    }),
    db.notification.count({ where }),
    db.notification.count({
      where: {
        recipientUserId: params.recipientUserId,
        readAt: null,
      },
    }),
  ]);

  return {
    items,
    total,
    unreadCount,
  };
}

export async function markNotificationRead(
  id: string,
  readAt: Date = new Date(),
  db: RepositoryContext = prisma,
) {
  return db.notification.update({
    where: { id },
    data: { readAt },
  });
}

export async function markAllNotificationsRead(
  recipientUserId: string,
  readAt: Date = new Date(),
  db: RepositoryContext = prisma,
) {
  const result = await db.notification.updateMany({
    where: {
      recipientUserId,
      readAt: null,
    },
    data: {
      readAt,
    },
  });

  return { updatedCount: result.count };
}
