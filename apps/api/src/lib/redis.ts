import { Redis } from "ioredis";
import { env } from "../config/env";

// One shared connection for the rate limit, the worker heartbeat and the health check.
// BullMQ opens its own connections from the same REDIS_URL (lib/queue.ts).
// lazyConnect: nothing connects until the first command, so importing this module is free.
// A failing command gives up quickly, because every caller degrades gracefully without Redis.
export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  connectTimeout: 5_000,
  commandTimeout: 3_000,
});

// Without a listener, ioredis logs every reconnect failure as an unhandled error event.
redis.on("error", () => undefined);

export async function checkRedis(): Promise<boolean> {
  try {
    const pong = await redis.ping();
    return pong === "PONG";
  } catch {
    return false;
  }
}
