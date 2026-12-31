import type {
  MobilePlatform,
  PushSettings,
  RegisterPushDeviceDto,
  UpdatePushSwitchesDto,
} from "@footconnect/shared";
import { env } from "../../../config/env";
import { computeBackoffMs } from "../../../lib/backoff";
import { logger } from "../../../lib/logger";
import { withTransaction, type RepositoryContext, type TransactionContext } from "../../../lib/transaction";
import { assertSessionLive } from "../../auth/live-session.service";
import * as usersService from "../../users/users.service";
import {
  DEVICE_NOT_REGISTERED,
  EXPO_BATCH_SIZE,
  getReceipts,
  PushRequestRefused,
  sendMessages,
  type PushTicket,
} from "./expo-push";
import { pushGroupOf, toPushMessage } from "./push-message";
import * as repo from "./push.repository";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** A push is old news this long after what it tells happened. */
const PUSH_LIFETIME_MS = 2 * HOUR_MS;
/** A phone where the app hasn't opened for this long is removed. */
const DEVICE_LIFETIME_MS = 60 * 24 * HOUR_MS;
/** Longer than a request to Expo can take. A worker that stops half-way leaves its pushes to the next. */
const CLAIM_MS = 2 * MINUTE_MS;
/** Expo's advice. It forgets a receipt after a day. */
const RECEIPT_DELAY_MS = 15 * MINUTE_MS;
const RECEIPT_LIFETIME_MS = 24 * HOUR_MS;
/** Failed attempts after which the wait stops growing, at about five minutes. */
const MAX_BACKOFF_ATTEMPTS = 7;

// ---- Devices ----

/**
 * This phone receives the account's pushes from now on, and no other account's. Only from a session
 * that can still be renewed: a phone that was signed out must not come back with an old access token.
 */
export async function registerDevice(
  userId: string,
  sessionId: string,
  input: RegisterPushDeviceDto,
  now: Date = new Date(),
): Promise<void> {
  await withTransaction(async (tx) => {
    await assertSessionLive(userId, sessionId, tx);
    await repo.saveDevice({ userId, ...input }, now, tx);
  });
}

/** Stops the account's pushes on this phone. Another account's phone is left alone. */
export function removeDevice(userId: string, token: string, tx?: RepositoryContext): Promise<void> {
  return repo.deleteDevice(userId, token, tx);
}

/** Stops the account's pushes everywhere. End its sessions first, or one could register again. */
export function removeAllDevices(userId: string, tx: RepositoryContext): Promise<void> {
  return repo.deleteDevicesOf(userId, tx);
}

// ---- Switches ----

export async function getPushSettings(userId: string): Promise<PushSettings> {
  const switches = (await usersService.getPushSwitches([userId])).get(userId)!;
  const available = (platform: MobilePlatform) => env.PUSH_PLATFORMS.includes(platform);
  return { switches, available: { ios: available("ios"), android: available("android") } };
}

export async function updatePushSwitches(
  userId: string,
  input: UpdatePushSwitchesDto,
): Promise<PushSettings> {
  await usersService.updatePushSwitches(userId, input);
  return getPushSettings(userId);
}

// ---- Writing ----

/** When a push about something that happened at this time becomes old news. */
export const pushExpiry = (occurredAt: Date) => new Date(occurredAt.getTime() + PUSH_LIFETIME_MS);

/**
 * Leaves a new notification's pushes for the worker, in the transaction that creates it. Also where
 * push is off: a process with it on may share the database.
 */
export async function queuePushes(
  notification: { id: string; recipientUserId: string; type: string },
  expiresAt: Date,
  tx: TransactionContext,
): Promise<void> {
  if (!pushGroupOf(notification.type)) return;
  const { id: notificationId, recipientUserId: userId } = notification;
  await repo.createDeliveries({ notificationId, userId, expiresAt }, tx);
}

/** The pushes about these that haven't been sent yet never are. The Inbox keeps the notifications. */
export function dropPushesAbout(
  resourceType: string,
  resourceIds: string[],
  tx: RepositoryContext,
): Promise<void> {
  return repo.dropWaiting({ resourceType, resourceId: { in: resourceIds } }, tx);
}

// ---- Sending ----

/**
 * Sends the pushes that are due, then asks what became of the earlier ones. Only for platforms where
 * push is on. Any number of workers can run this at once.
 */
export async function deliverPushes(clock: () => Date = () => new Date()): Promise<void> {
  const platforms = env.PUSH_PLATFORMS;
  if (platforms.length === 0) return;

  await repo.deleteDevicesNotSeenSince(new Date(clock().getTime() - DEVICE_LIFETIME_MS));

  for (;;) {
    const now = clock();
    const claimed = await repo.claimDeliveries("WAITING", platforms, {
      now,
      until: claimEnd(now),
      limit: EXPO_BATCH_SIZE,
    });
    const answered = await sendClaimed(claimed, clock);
    if (!answered || claimed.length < EXPO_BATCH_SIZE) break;
  }

  await checkReceipts(platforms, clock());
}

const claimEnd = (now: Date) => new Date(now.getTime() + CLAIM_MS);

/** False if Expo couldn't be reached. */
async function sendClaimed(claimed: repo.ClaimedDelivery[], clock: () => Date): Promise<boolean> {
  if (claimed.length === 0) return true;
  const now = clock();
  const recipients = [...new Set(claimed.map(({ notification }) => notification.recipientUserId))];
  const [switches, unread] = await Promise.all([
    usersService.getPushSwitches(recipients),
    repo.countUnread(recipients),
  ]);

  const isWanted = ({ notification, expiresAt }: repo.ClaimedDelivery) => {
    const group = pushGroupOf(notification.type);
    return (
      expiresAt > now &&
      notification.readAt === null &&
      group !== null &&
      switches.get(notification.recipientUserId)?.[group] === true
    );
  };
  await repo.settle(claimed.filter((delivery) => !isWanted(delivery)).map(({ id }) => id), "WAITING", "DROPPED");

  const batches = [claimed.filter(isWanted)];
  for (let batch = batches.shift(); batch; batch = batches.shift()) {
    const result = await sendBatch(batch, unread, clock());
    if (result === "unreachable") {
      await postpone([batch, ...batches].flat(), clock());
      return false;
    }
    if (result === "refused") {
      // One wrong message must not hold up everyone else's: halve the batch until it is alone.
      const half = Math.ceil(batch.length / 2);
      batches.unshift(batch.slice(0, half), batch.slice(half));
      await repo.renewClaim(batches.flat().map(({ id }) => id), claimEnd(clock()));
    }
  }
  return true;
}

/** `refused` means Expo takes none of it because of one message, and nothing has been saved. */
async function sendBatch(
  batch: repo.ClaimedDelivery[],
  unread: Map<string, number>,
  now: Date,
): Promise<"done" | "refused" | "unreachable"> {
  // Read again right before each request: a text can be taken back while Expo answers an earlier one (ADR 0008).
  const deliveries = await repo.readDeliveries(batch.map(({ id }) => id), "WAITING");
  if (deliveries.length === 0) return "done";

  let tickets: PushTicket[];
  try {
    tickets = await sendMessages(
      deliveries.map(({ notification, device, expiresAt }) =>
        toPushMessage(notification, {
          token: device.token,
          expiresAt,
          unreadCount: unread.get(notification.recipientUserId) ?? 0,
          now,
        }),
      ),
    );
  } catch (err) {
    const error = (err as Error).message;
    if (!(err instanceof PushRequestRefused)) {
      logger.warn({ error }, "Could not reach Expo; trying these pushes again later");
      return "unreachable";
    }
    if (deliveries.length > 1) return "refused";
    logger.warn({ error, deliveryId: deliveries[0]!.id }, "Expo refused a push");
    await repo.settle([deliveries[0]!.id], "WAITING", "FAILED");
    return "done";
  }

  const outcomes = deliveries.map((delivery, i) => ({ delivery, ticket: tickets[i]! }));
  await repo.markSent(
    outcomes.flatMap(({ delivery, ticket }) =>
      "ticketId" in ticket ? [{ id: delivery.id, ticketId: ticket.ticketId }] : [],
    ),
    now,
    new Date(now.getTime() + RECEIPT_DELAY_MS),
  );
  for (const { delivery, ticket } of outcomes) {
    if ("error" in ticket) await fail(delivery, ticket.error, now);
  }
  return "done";
}

async function postpone(deliveries: repo.ClaimedDelivery[], now: Date): Promise<void> {
  for (const { id, attempts } of deliveries) {
    const delay = computeBackoffMs(Math.min(attempts + 1, MAX_BACKOFF_ATTEMPTS));
    await repo.postpone(id, attempts + 1, new Date(now.getTime() + delay));
  }
}

async function fail(delivery: repo.ClaimedDelivery, error: string, sentAt: Date): Promise<void> {
  await repo.settle([delivery.id], delivery.status, "FAILED");
  if (error === DEVICE_NOT_REGISTERED) await repo.deleteDeadDevice(delivery.deviceId, sentAt);
  else logger.warn({ error, deliveryId: delivery.id }, "A push failed");
}

// ---- Receipts ----

async function checkReceipts(platforms: MobilePlatform[], now: Date): Promise<void> {
  // Claimed until the next time they are worth asking for, in case Expo has no answer yet.
  const until = new Date(now.getTime() + RECEIPT_DELAY_MS);
  const claimed = await repo.claimDeliveries("SENT", platforms, { now, until, limit: EXPO_BATCH_SIZE });
  if (claimed.length === 0) return;

  let receipts: Awaited<ReturnType<typeof getReceipts>>;
  try {
    receipts = await getReceipts(claimed.map(({ ticketId }) => ticketId!));
  } catch (err) {
    logger.warn({ error: (err as Error).message }, "Could not ask Expo for push receipts; asking again later");
    return;
  }

  const done: string[] = [];
  for (const delivery of claimed) {
    const receipt = receipts.get(delivery.ticketId!);
    const sentAt = delivery.sentAt!;
    if (receipt && "error" in receipt) await fail(delivery, receipt.error, sentAt);
    else if (receipt || sentAt.getTime() + RECEIPT_LIFETIME_MS <= now.getTime()) done.push(delivery.id);
  }
  await repo.settle(done, "SENT", "SENT");
}
