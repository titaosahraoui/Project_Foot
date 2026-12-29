import { randomUUID } from "node:crypto";
import type { PushData } from "@footconnect/shared";
import { z } from "zod";
import { env } from "../../../config/env";
import { logger } from "../../../lib/logger";

// Expo's push service (ADR 0010): https://docs.expo.dev/push-notifications/sending-notifications

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push";
const REQUEST_TIMEOUT_MS = 10_000;

/** The most messages, and tickets, one request may carry. Expo takes more tickets than this. */
export const EXPO_BATCH_SIZE = 100;

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: PushData;
  badge: number;
  collapseId: string;
  tag: string;
  priority: "high";
  /** In seconds since 1970. */
  expiration: number;
  sound?: "default";
  channelId?: string;
}

export type PushTicket = { ticketId: string } | { error: string };
export type PushReceipt = { delivered: true } | { error: string };

export const DEVICE_NOT_REGISTERED = "DeviceNotRegistered";

/** Expo won't take this request, however often it is sent: one of its messages is wrong. */
export class PushRequestRefused extends Error {}

const failureSchema = z.object({
  status: z.literal("error"),
  details: z.object({ error: z.string().optional() }).passthrough().nullish(),
});
const ticketsSchema = z.object({
  data: z.array(z.union([z.object({ status: z.literal("ok"), id: z.string().min(1) }), failureSchema])),
});
const receiptsSchema = z.object({
  data: z.record(z.union([z.object({ status: z.literal("ok") }), failureSchema])),
});

/** Expo's own word for what went wrong. Never its message, which repeats the phone's address. */
const errorOf = ({ details }: z.infer<typeof failureSchema>) => ({ error: details?.error ?? "Unknown" });

async function post(path: string, body: unknown): Promise<unknown> {
  const response = await fetch(`${EXPO_PUSH_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${env.EXPO_ACCESS_TOKEN}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (response.ok) return response.json();

  const answer = (await response.json().catch(() => null)) as { errors?: { code?: unknown }[] } | null;
  const message = `Expo answered ${response.status} ${String(answer?.errors?.[0]?.code ?? "")}`.trim();
  throw response.status === 400 ? new PushRequestRefused(message) : new Error(message);
}

/** Hands messages to Expo. One ticket each, in the same order. Throws if Expo didn't take the request. */
export async function sendMessages(messages: PushMessage[]): Promise<PushTicket[]> {
  if (env.PUSH_LOG_ONLY) return messages.map(logInstead);

  const { data } = ticketsSchema.parse(await post("/send", messages));
  if (data.length !== messages.length) {
    throw new Error(`Expo answered ${messages.length} messages with ${data.length} tickets`);
  }
  return data.map((ticket) => (ticket.status === "ok" ? { ticketId: ticket.id } : errorOf(ticket)));
}

/** What became of these tickets. One Expo doesn't know yet, or any more, is left out. */
export async function getReceipts(ticketIds: string[]): Promise<Map<string, PushReceipt>> {
  if (env.PUSH_LOG_ONLY) return new Map(ticketIds.map((id) => [id, { delivered: true }]));

  const { data } = receiptsSchema.parse(await post("/getReceipts", { ids: ticketIds }));
  return new Map(
    Object.entries(data).map(([id, receipt]) => [id, receipt.status === "ok" ? { delivered: true } : errorOf(receipt)]),
  );
}

/** The local world's stand-in for Expo. A warning, because that is the least the local world shows. */
function logInstead({ to, title, body }: PushMessage): PushTicket {
  logger.warn({ to, title, body }, "Push, written here instead of sent");
  return { ticketId: `local-${randomUUID()}` };
}
