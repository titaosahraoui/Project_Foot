import type { MobilePlatform } from "@footconnect/shared";
import type { PushDeliveryStatus } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import type { RepositoryContext, TransactionContext } from "../../../lib/transaction";

// ---- Devices ----

/**
 * Saves the phone for this account. Another account's row for the same phone is deleted, not changed,
 * so what was still on its way to that account goes with it.
 */
export async function saveDevice(
  { userId, token, platform }: { userId: string; token: string; platform: MobilePlatform },
  now: Date,
  tx: TransactionContext,
): Promise<void> {
  // Two accounts can register the same phone at once, when one signs in right after the other.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`push_device:${token}`}))`;
  await tx.pushDevice.deleteMany({ where: { token, userId: { not: userId } } });
  await tx.pushDevice.upsert({
    where: { token },
    create: { userId, token, platform, lastSeenAt: now },
    update: { platform, lastSeenAt: now },
  });
}

export async function deleteDevice(
  userId: string,
  token: string,
  db: RepositoryContext = prisma,
): Promise<void> {
  await db.pushDevice.deleteMany({ where: { userId, token } });
}

export async function deleteDevicesOf(userId: string, db: RepositoryContext): Promise<void> {
  await db.pushDevice.deleteMany({ where: { userId } });
}

export async function deleteDevicesNotSeenSince(time: Date): Promise<void> {
  await prisma.pushDevice.deleteMany({ where: { lastSeenAt: { lt: time } } });
}

/** Deletes a phone Expo no longer reaches, unless the app has opened there since the push was sent. */
export async function deleteDeadDevice(id: string, sentAt: Date): Promise<void> {
  await prisma.pushDevice.deleteMany({ where: { id, lastSeenAt: { lte: sentAt } } });
}

// ---- Deliveries ----
//
// Every change names the status it changes from: a worker that stalled for so long that another took
// over its deliveries must not overwrite what the other saved.

/** One waiting delivery for each phone the account has now. */
export async function createDeliveries(
  { notificationId, userId, expiresAt }: { notificationId: string; userId: string; expiresAt: Date },
  tx: TransactionContext,
): Promise<void> {
  // Locked, so a phone being signed out waits, and then takes these with it.
  const devices = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "push_devices" WHERE "userId" = ${userId} ORDER BY "id" FOR KEY SHARE
  `;
  if (devices.length === 0) return;
  const now = new Date();
  await tx.pushDelivery.createMany({
    data: devices.map(({ id }) => ({ notificationId, deviceId: id, expiresAt, nextAttemptAt: now })),
    skipDuplicates: true,
  });
}

/**
 * Takes deliveries that are due, so no other worker does before `until`. If this one stops half-way,
 * they are due again then.
 */
export async function claimDeliveries(
  status: Extract<PushDeliveryStatus, "WAITING" | "SENT">,
  platforms: MobilePlatform[],
  { now, until, limit }: { now: Date; until: Date; limit: number },
) {
  const claimed = await prisma.$queryRaw<{ id: string }[]>`
    WITH due AS MATERIALIZED (
      SELECT p."id"
      FROM "push_deliveries" p
      JOIN "push_devices" d ON d."id" = p."deviceId"
      WHERE p."status" = ${status}::"PushDeliveryStatus"
        AND p."nextAttemptAt" <= ${now}
        AND d."platform"::text = ANY(${platforms}::text[])
      ORDER BY p."nextAttemptAt"
      LIMIT ${limit}
      FOR UPDATE OF p SKIP LOCKED
    )
    UPDATE "push_deliveries" p SET "nextAttemptAt" = ${until}
    FROM due WHERE p."id" = due."id"
    RETURNING p."id"
  `;
  return readDeliveries(claimed.map(({ id }) => id), status);
}

/** Those of these that still have this status, as they are now. */
export function readDeliveries(ids: string[], status: PushDeliveryStatus) {
  return prisma.pushDelivery.findMany({
    where: { id: { in: ids }, status },
    include: { device: true, notification: true },
    orderBy: { createdAt: "asc" },
  });
}
export type ClaimedDelivery = Awaited<ReturnType<typeof readDeliveries>>[number];

/** Keeps deliveries this worker took, when sending them takes longer than expected. */
export async function renewClaim(ids: string[], until: Date): Promise<void> {
  await prisma.pushDelivery.updateMany({
    where: { id: { in: ids }, status: "WAITING" },
    data: { nextAttemptAt: until },
  });
}

export async function markSent(
  sent: { id: string; ticketId: string }[],
  sentAt: Date,
  checkReceiptAt: Date,
): Promise<void> {
  // A delivery can be gone by now: updateMany doesn't mind.
  await prisma.$transaction(
    sent.map(({ id, ticketId }) =>
      prisma.pushDelivery.updateMany({
        where: { id, status: "WAITING" },
        data: { status: "SENT", ticketId, sentAt, nextAttemptAt: checkReceiptAt },
      }),
    ),
  );
}

/** Nothing is left to do for these. */
export async function settle(
  ids: string[],
  from: PushDeliveryStatus,
  status: PushDeliveryStatus,
): Promise<void> {
  if (ids.length === 0) return;
  await prisma.pushDelivery.updateMany({
    where: { id: { in: ids }, status: from },
    data: { status, nextAttemptAt: null },
  });
}

export async function dropWaiting(
  notification: { resourceType: string; resourceId: { in: string[] } },
  db: RepositoryContext,
): Promise<void> {
  await db.pushDelivery.updateMany({
    where: { status: "WAITING", notification },
    data: { status: "DROPPED", nextAttemptAt: null },
  });
}

export async function postpone(id: string, attempts: number, nextAttemptAt: Date): Promise<void> {
  await prisma.pushDelivery.updateMany({
    where: { id, status: "WAITING" },
    data: { attempts, nextAttemptAt },
  });
}

/** How many notifications each account hasn't read, for the number on the app's icon. */
export async function countUnread(userIds: string[]): Promise<Map<string, number>> {
  const counts = await prisma.notification.groupBy({
    by: ["recipientUserId"],
    where: { recipientUserId: { in: userIds }, readAt: null },
    _count: true,
  });
  return new Map(counts.map(({ recipientUserId, _count }) => [recipientUserId, _count]));
}
