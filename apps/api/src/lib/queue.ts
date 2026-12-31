import { Queue, type ConnectionOptions, type Job, type JobsOptions } from "bullmq";
import { env } from "../config/env";

// ---------------------------------------------------------------------------
// Lifecycle Queue Constants & Types (M13-T02)
// ---------------------------------------------------------------------------

export const LIFECYCLE_QUEUE_NAME = "lifecycle";

export const LIFECYCLE_JOB_NAMES = [
  "challenge-expiry",
  "availability-expiry",
  "booking-expiry",
  "outcome-finalization",
  "lineup-lock",
  "result-deadline",
  "consensus-finalization",
  "reply-reminder",
  "match-reminder",
  "challenge-reminder",
  "booking-request-reminder",
  "score-reminder",
  "score-request",
  "captain-score-deadline",
  "tournament-entries-close",
  "tournament-draw",
  "tournament-withdrawal",
  "tournament-answer-deadline",
  "tournament-answer-reminder",
] as const;

export type LifecycleJobName = (typeof LIFECYCLE_JOB_NAMES)[number];

export interface LifecycleJobData {
  jobName: LifecycleJobName;
  resourceId: string;
  deadlineIso: string;
  payload?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Deterministic Job IDs
// Format: <name>.<base64url(resourceId)>.<base64url(deadlineIso)>
// ---------------------------------------------------------------------------

export function buildLifecycleJobId(
  jobName: LifecycleJobName,
  resourceId: string,
  deadline: string | Date,
): string {
  const deadlineIso = typeof deadline === "string" ? deadline : deadline.toISOString();
  return `${jobName}.${Buffer.from(resourceId).toString("base64url")}.${Buffer.from(deadlineIso).toString("base64url")}`;
}

// ---------------------------------------------------------------------------
// Retry & Retention Configuration
// - Bounded exponential backoff (1s, 2s, 4s, 8s, 16s across 5 attempts)
// - Retained failed jobs (removeOnFail: false) for observability & recovery
// ---------------------------------------------------------------------------

export const LIFECYCLE_JOB_DEFAULTS: JobsOptions = {
  attempts: 5,
  backoff: {
    type: "exponential",
    delay: 1000,
  },
  removeOnComplete: {
    age: 24 * 3600, // 24 hours
    count: 1000,
  },
  removeOnFail: false, // Retained failed jobs
};

// ---------------------------------------------------------------------------
// Redis Connection
// ---------------------------------------------------------------------------

export function parseRedisConnection(urlStr: string = env.REDIS_URL): ConnectionOptions {
  try {
    const url = new URL(urlStr);
    const isTls = url.protocol === "rediss:";
    return {
      host: url.hostname,
      port: url.port ? Number(url.port) : 6379,
      username: url.username ? decodeURIComponent(url.username) : undefined,
      password: url.password ? decodeURIComponent(url.password) : undefined,
      tls: isTls ? {} : undefined,
      maxRetriesPerRequest: null,
    };
  } catch {
    return {
      host: "127.0.0.1",
      port: 6379,
      maxRetriesPerRequest: null,
    };
  }
}

// ---------------------------------------------------------------------------
// Queue Management
// ---------------------------------------------------------------------------

let lifecycleQueue: Queue<LifecycleJobData> | null = null;

export function getLifecycleQueue(): Queue<LifecycleJobData> {
  if (!lifecycleQueue) {
    lifecycleQueue = new Queue<LifecycleJobData>(LIFECYCLE_QUEUE_NAME, {
      connection: { ...parseRedisConnection(), maxRetriesPerRequest: 1, enableOfflineQueue: false },
      defaultJobOptions: LIFECYCLE_JOB_DEFAULTS,
    });
  }
  return lifecycleQueue;
}

export async function closeLifecycleQueue(): Promise<void> {
  if (lifecycleQueue) {
    await lifecycleQueue.close();
    lifecycleQueue = null;
  }
}

/**
 * Enqueues a lifecycle job with deterministic job ID and optional calculated delay.
 */
export async function enqueueLifecycleJob(
  jobName: LifecycleJobName,
  resourceId: string,
  deadline: string | Date,
  payload?: Record<string, unknown>,
  queue: Queue<LifecycleJobData> = getLifecycleQueue(),
  now: Date = new Date(),
): Promise<Job<LifecycleJobData>> {
  const deadlineIso = typeof deadline === "string" ? deadline : deadline.toISOString();
  const deadlineMs = new Date(deadlineIso).getTime();
  const delay = Math.max(0, deadlineMs - now.getTime());
  const jobId = buildLifecycleJobId(jobName, resourceId, deadlineIso);

  return queue.add(
    jobName,
    {
      jobName,
      resourceId,
      deadlineIso,
      payload,
    },
    {
      ...LIFECYCLE_JOB_DEFAULTS,
      jobId,
      delay,
    },
  );
}

/**
 * Safe wrapper for enqueueLifecycleJob that catches any connection issues
 * without aborting main domain operations when Redis is unavailable or unconfigured.
 */
export async function tryEnqueueLifecycleJob(
  jobName: LifecycleJobName,
  resourceId: string,
  deadline: string | Date,
  payload?: Record<string, unknown>,
  queue?: Queue<LifecycleJobData>,
  now?: Date,
): Promise<Job<LifecycleJobData> | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      enqueueLifecycleJob(jobName, resourceId, deadline, payload, queue, now),
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), 2000); }),
    ]);
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
