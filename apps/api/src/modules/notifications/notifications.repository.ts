import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import type { RepositoryContext } from "../../lib/transaction";
import type { CreateNotificationInput } from "@footconnect/shared";

// ---------------------------------------------------------------------------
// Notifications Repository (M13-T01)
// ---------------------------------------------------------------------------

/** Idempotent: a notification that exists already is returned as it is, with `isNew` false. */
export async function createOrGetNotification(data: CreateNotificationInput, db: RepositoryContext) {
  const { recipientUserId, eventKey } = data;
  const { count } = await db.notification.createMany({
    data: [
      {
        recipientUserId,
        type: data.type,
        title: data.title,
        body: data.body,
        resourceType: data.resourceType ?? null,
        resourceId: data.resourceId ?? null,
        eventKey,
      },
    ],
    skipDuplicates: true,
  });
  const notification = await db.notification.findUniqueOrThrow({
    where: { recipientUserId_eventKey: { recipientUserId, eventKey } },
  });
  return { notification, isNew: count === 1 };
}

/** Which of these event keys these users have a notification with. */
export async function findSentEventKeys(
  userIds: string[],
  eventKeys: string[],
  db: RepositoryContext,
): Promise<string[]> {
  const rows = await db.notification.findMany({
    where: { recipientUserId: { in: userIds }, eventKey: { in: eventKeys } },
    select: { eventKey: true },
  });
  return rows.map((row) => row.eventKey);
}

export async function findEventKeys(eventKeyPrefixes: string[], db: RepositoryContext): Promise<string[]> {
  const rows = await db.notificationOutbox.findMany({
    where: { OR: eventKeyPrefixes.map((prefix) => ({ eventKey: { startsWith: prefix } })) },
    select: { eventKey: true },
  });
  return rows.map((row) => row.eventKey);
}

/** Which of these events were recorded and wait to be sent. */
export async function findWaitingEventKeys(eventKeys: string[], db: RepositoryContext): Promise<string[]> {
  const rows = await db.notificationOutbox.findMany({
    where: { eventKey: { in: eventKeys }, processedAt: null },
    select: { eventKey: true },
  });
  return rows.map((row) => row.eventKey);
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

export async function deleteNotificationsOf(
  recipientUserId: string,
  db: RepositoryContext,
): Promise<void> {
  await db.notification.deleteMany({ where: { recipientUserId } });
}

/** Deletes the events whose key starts like this, with everyone's notifications of them. */
export async function deleteEvents(eventKeyPrefix: string, db: RepositoryContext): Promise<void> {
  const where = { eventKey: { startsWith: eventKeyPrefix } };
  // The events first: that waits for the worker to finish sending one it has claimed.
  await db.notificationOutbox.deleteMany({ where });
  await db.notification.deleteMany({ where });
}

/** Takes the reason out of the events whose key starts like this, and returns it for each that had one. */
export function takeReasons(eventKeyPrefix: string, db: RepositoryContext): Promise<{ eventKey: string; reason: string }[]> {
  // Waits for the worker to finish sending one it has claimed.
  return db.$queryRaw<{ eventKey: string; reason: string }[]>`
    WITH "told" AS (
      SELECT "eventKey", "payload"->>'reason' AS "reason" FROM "notification_outbox"
      WHERE starts_with("eventKey", ${eventKeyPrefix}) AND "payload" ? 'reason'
      FOR UPDATE
    )
    UPDATE "notification_outbox" AS "event" SET "payload" = "event"."payload" - 'reason'
    FROM "told" WHERE "event"."eventKey" = "told"."eventKey"
    RETURNING "told"."eventKey", "told"."reason"
  `;
}

/** Gives everyone's notification of this event another ending. */
export async function replaceEnding(eventKey: string, from: string, to: string, db: RepositoryContext): Promise<void> {
  await db.$executeRaw`
    UPDATE "notifications" SET "body" = left("body", -length(${from}::text)) || ${to}::text
    WHERE starts_with("eventKey", ${`${eventKey}:`}) AND right("body", length(${from}::text)) = ${from}::text
  `;
}

// ---------------------------------------------------------------------------
// Transactional Outbox Repository (M13-T04)
// ---------------------------------------------------------------------------

export interface CreateOutboxRecordInput {
  eventKey: string;
  eventType: string;
  payload: Prisma.InputJsonValue;
  occurredAt?: Date;
  nextAttemptAt?: Date;
}

export async function createOutboxRecord(
  data: CreateOutboxRecordInput,
  db: RepositoryContext = prisma,
) {
  if (!db || !(db as any).notificationOutbox) {
    return {
      eventKey: data.eventKey,
      eventType: data.eventType,
      payload: data.payload,
      occurredAt: data.occurredAt ?? new Date(),
      processedAt: null,
      attemptCount: 0,
      lastError: null,
      nextAttemptAt: data.nextAttemptAt ?? new Date(),
    } as any;
  }
  try {
    return await db.notificationOutbox.upsert({
      where: { eventKey: data.eventKey },
      update: {}, // Idempotent: don't overwrite if existing
      create: {
        eventKey: data.eventKey,
        eventType: data.eventType,
        payload: data.payload,
        occurredAt: data.occurredAt ?? new Date(),
        nextAttemptAt: data.nextAttemptAt ?? new Date(),
      },
    });
  } catch (err: any) {
    if (err?.code === "P2002") {
      return (db as any).notificationOutbox.findUnique({
        where: { eventKey: data.eventKey },
      });
    }
    throw err;
  }
}

/** Several at once. One already recorded stays as it is. */
export async function createOutboxRecords(data: CreateOutboxRecordInput[], db: RepositoryContext): Promise<void> {
  await db.notificationOutbox.createMany({ data, skipDuplicates: true });
}

/** Records an event whose notifications are sent with it. False if it was already recorded. */
export async function createProcessedOutboxRecord(
  data: { eventKey: string; eventType: string; payload: Prisma.InputJsonValue; processedAt: Date },
  db: RepositoryContext,
): Promise<boolean> {
  const { count } = await db.notificationOutbox.createMany({
    data: [{ ...data, occurredAt: data.processedAt }],
    skipDuplicates: true,
  });
  return count === 1;
}

export async function findUnprocessedOutboxRecords(
  now: Date = new Date(),
  limit: number = 50,
  db: RepositoryContext = prisma,
) {
  return db.notificationOutbox.findMany({
    where: {
      processedAt: null,
      nextAttemptAt: { lte: now },
    },
    orderBy: { occurredAt: "asc" },
    take: limit,
  });
}

/** How many weren't processed yet. Until the transaction ends, nobody else can process them. */
export async function markOutboxRecordsProcessed(
  eventKeys: string[],
  processedAt: Date,
  db: RepositoryContext,
): Promise<number> {
  const { count } = await db.notificationOutbox.updateMany({
    where: { eventKey: { in: eventKeys }, processedAt: null },
    data: {
      processedAt,
      lastError: null,
    },
  });
  return count;
}

/** Makes the event this transaction's to send. False when it was sent, withdrawn or changed since it was read. */
export async function claimOutboxRecord(
  { eventKey, payload }: { eventKey: string; payload: Prisma.JsonValue },
  now: Date,
  db: RepositoryContext,
): Promise<boolean> {
  const { count } = await db.notificationOutbox.updateMany({
    where: { eventKey, processedAt: null, payload: { equals: payload as Prisma.InputJsonValue } },
    data: { processedAt: now, lastError: null },
  });
  return count === 1;
}

export async function markOutboxRecordFailed(
  eventKey: string,
  attemptCount: number,
  lastError: string,
  nextAttemptAt: Date,
  db: RepositoryContext = prisma,
) {
  return db.notificationOutbox.update({
    where: { eventKey },
    data: {
      attemptCount,
      lastError: lastError.slice(0, 1000),
      nextAttemptAt,
    },
  });
}

export async function findOutboxRecordByEventKey(
  eventKey: string,
  db: RepositoryContext = prisma,
) {
  return db.notificationOutbox.findUnique({
    where: { eventKey },
  });
}
