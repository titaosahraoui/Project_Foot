import { createHash } from "node:crypto";
import type { WorkerHeartbeat } from "@footconnect/shared";
import { logger } from "./logger";
import { redis } from "./redis";

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

export const WORKER_HEARTBEAT_KEY = "heartbeat:lifecycle-worker";
export const DEFAULT_HEARTBEAT_TTL_SECONDS = 60;

// -----------------------------------------------------------------------------
// Worker Heartbeat (M14-T04)
// -----------------------------------------------------------------------------

export interface WorkerHeartbeatPayload {
  workerId: string;
  timestamp: string;
  status: "ok";
  pid?: number;
}

/**
 * Writes worker heartbeat to Redis with TTL.
 * Missing worker heartbeat degrades health without marking database down.
 */
export async function recordWorkerHeartbeat(
  workerId = "lifecycle-worker",
  ttlSeconds = DEFAULT_HEARTBEAT_TTL_SECONDS,
  now = new Date(),
): Promise<void> {
  const payload: WorkerHeartbeatPayload = {
    workerId,
    timestamp: now.toISOString(),
    status: "ok",
    pid: process.pid,
  };

  try {
    await redis.set(WORKER_HEARTBEAT_KEY, JSON.stringify(payload), "EX", ttlSeconds);
  } catch (err: any) {
    logger.warn({ error: err?.message }, "Failed to record worker heartbeat in Redis");
  }
}

/**
 * Reads worker heartbeat from Redis.
 * Returns status: "ok" if present and valid, "missing" if absent or unparseable,
 * or "expired" if timestamp exceeds TTL.
 */
export async function getWorkerHeartbeat(
  now = new Date(),
  ttlSeconds = DEFAULT_HEARTBEAT_TTL_SECONDS,
): Promise<WorkerHeartbeat> {
  try {
    const raw: string | WorkerHeartbeatPayload | null = await redis.get(WORKER_HEARTBEAT_KEY);
    if (!raw) {
      return { status: "missing", lastHeartbeat: null };
    }

    const data: WorkerHeartbeatPayload =
      typeof raw === "string" ? JSON.parse(raw) : raw;

    if (!data.timestamp) {
      return { status: "missing", lastHeartbeat: null };
    }

    const heartbeatTime = new Date(data.timestamp).getTime();
    const ageSeconds = (now.getTime() - heartbeatTime) / 1000;

    if (ageSeconds > ttlSeconds * 1.5) {
      return {
        status: "expired",
        lastHeartbeat: data.timestamp,
        workerId: data.workerId,
      };
    }

    return {
      status: "ok",
      lastHeartbeat: data.timestamp,
      workerId: data.workerId,
    };
  } catch (err: any) {
    logger.warn({ error: err?.message }, "Failed to read worker heartbeat from Redis");
    return { status: "missing", lastHeartbeat: null };
  }
}

// -----------------------------------------------------------------------------
// Structured Transition Logging & Sanitization (M14-T04)
// -----------------------------------------------------------------------------

export interface TransitionContext {
  requestId?: string;
  actorId?: string;
  teamId?: string;
  pitchId?: string;
  bookingId?: string;
  matchId?: string;
  transition: string;
  previousState?: string | null;
  nextState?: string | null;
  idempotencyKey?: string | null;
  idempotencyKeyHash?: string | null;
  durationMs?: number | null;
  metadata?: Record<string, unknown>;
}

export interface SanitizedTransitionLog {
  requestId?: string;
  actorId?: string;
  teamId?: string;
  pitchId?: string;
  bookingId?: string;
  matchId?: string;
  transition: string;
  previousState?: string | null;
  nextState?: string | null;
  idempotencyKeyHash?: string | null;
  durationMs?: number | null;
  metadata?: Record<string, unknown>;
}

const REDACTED_STRING = "[REDACTED]";
const REDACTED_COORDINATES = "[REDACTED_COORDINATES]";

const SENSITIVE_KEY_PATTERNS = [
  /token/i,
  /password/i,
  /secret/i,
  /bearer/i,
  /auth/i,
  /cookie/i,
  /session/i,
];

const COORDINATE_KEY_PATTERNS = [
  /^lat$/i,
  /^lng$/i,
  /originlat/i,
  /originlng/i,
  /^origin$/i,
  /coordinates/i,
  /latitude/i,
  /longitude/i,
];

const NOTE_KEY_PATTERNS = [
  /notes/i,
  /reason/i,
  /dispute/i,
  /resolution/i,
];

function sanitizeValue(key: string, val: unknown): unknown {
  if (val === null || val === undefined) return val;

  // Check sensitive keys (tokens, passwords)
  if (SENSITIVE_KEY_PATTERNS.some((p) => p.test(key))) {
    return REDACTED_STRING;
  }

  // Check coordinates keys
  if (COORDINATE_KEY_PATTERNS.some((p) => p.test(key))) {
    return REDACTED_COORDINATES;
  }

  // Check dispute notes (never log full dispute notes)
  if (NOTE_KEY_PATTERNS.some((p) => p.test(key)) && typeof val === "string") {
    return {
      hasNotes: true,
      length: val.length,
      noteHash: createHash("sha256").update(val).digest("hex").slice(0, 8),
    };
  }

  // String value inspection (Bearer, JWT, etc.)
  if (typeof val === "string") {
    if (val.startsWith("Bearer ") || val.startsWith("eyJ") || val.includes("$argon2")) {
      return REDACTED_STRING;
    }
    return val;
  }

  if (typeof val === "object") {
    if (Array.isArray(val)) {
      return val.map((item, idx) => sanitizeValue(String(idx), item));
    }
    const cleanObj: Record<string, unknown> = {};
    for (const [subKey, subVal] of Object.entries(val as Record<string, unknown>)) {
      cleanObj[subKey] = sanitizeValue(subKey, subVal);
    }
    return cleanObj;
  }

  return val;
}

/**
 * Sanitizes transition payload to strictly prevent token, password, coordinate,
 * or full dispute note leakage.
 */
export function sanitizeTransitionPayload(context: TransitionContext): SanitizedTransitionLog {
  let idempotencyKeyHash = context.idempotencyKeyHash;
  if (!idempotencyKeyHash && context.idempotencyKey) {
    idempotencyKeyHash = createHash("sha256")
      .update(context.idempotencyKey)
      .digest("hex")
      .slice(0, 16);
  }

  const result: SanitizedTransitionLog = {
    transition: context.transition,
    previousState: context.previousState,
    nextState: context.nextState,
  };

  if (context.requestId) result.requestId = context.requestId;
  if (context.actorId) result.actorId = context.actorId;
  if (context.teamId) result.teamId = context.teamId;
  if (context.pitchId) result.pitchId = context.pitchId;
  if (context.bookingId) result.bookingId = context.bookingId;
  if (context.matchId) result.matchId = context.matchId;
  if (idempotencyKeyHash) result.idempotencyKeyHash = idempotencyKeyHash;
  if (typeof context.durationMs === "number") result.durationMs = context.durationMs;

  if (context.metadata && typeof context.metadata === "object") {
    const cleanMeta: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(context.metadata)) {
      cleanMeta[k] = sanitizeValue(k, v);
    }
    result.metadata = cleanMeta;
  }

  return result;
}

const recentTransitions: SanitizedTransitionLog[] = [];
const MAX_RECENT_TRANSITIONS = 100;

/**
 * Emits a structured lifecycle transition log.
 */
export function logLifecycleTransition(context: TransitionContext): void {
  const sanitized = sanitizeTransitionPayload(context);

  recentTransitions.push(sanitized);
  if (recentTransitions.length > MAX_RECENT_TRANSITIONS) {
    recentTransitions.shift();
  }

  logger.info({ transition: sanitized }, `[lifecycle.transition] ${sanitized.transition}`);
}

export function getRecentTransitions(): readonly SanitizedTransitionLog[] {
  return recentTransitions;
}

// -----------------------------------------------------------------------------
// Counters & Timers Metrics Registry (M14-T04)
// -----------------------------------------------------------------------------

export type MetricCounterName =
  | "challenge_conversion"
  | "booking_conflict"
  | "booking_confirmation"
  | "no_show"
  | "result_verification_method"
  | "disputes"
  | "worker_failures"
  | "rating_application_failures";

export type MetricTimerName =
  | "challenge_conversion"
  | "booking_confirmation"
  | "result_verification"
  | "worker_job";

interface TimerStats {
  count: number;
  sumMs: number;
  avgMs: number;
  minMs: number;
  maxMs: number;
}

class MetricsRegistry {
  private counters = new Map<string, number>();
  private timers = new Map<string, { count: number; sumMs: number; minMs: number; maxMs: number }>();

  private formatKey(name: string, labels?: Record<string, string>): string {
    if (!labels || Object.keys(labels).length === 0) return name;
    const sorted = Object.entries(labels)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}="${v}"`)
      .join(",");
    return `${name}{${sorted}}`;
  }

  incrementCounter(name: MetricCounterName, labels?: Record<string, string>, delta = 1): void {
    const key = this.formatKey(name, labels);
    const current = this.counters.get(key) ?? 0;
    this.counters.set(key, current + delta);
  }

  getCounter(name: MetricCounterName, labels?: Record<string, string>): number {
    const key = this.formatKey(name, labels);
    return this.counters.get(key) ?? 0;
  }

  recordTimer(name: MetricTimerName, durationMs: number, labels?: Record<string, string>): void {
    const key = this.formatKey(name, labels);
    const existing = this.timers.get(key);
    if (!existing) {
      this.timers.set(key, {
        count: 1,
        sumMs: durationMs,
        minMs: durationMs,
        maxMs: durationMs,
      });
    } else {
      existing.count += 1;
      existing.sumMs += durationMs;
      existing.minMs = Math.min(existing.minMs, durationMs);
      existing.maxMs = Math.max(existing.maxMs, durationMs);
    }
  }

  startTimer(name: MetricTimerName, labels?: Record<string, string>): () => number {
    const start = Date.now();
    return () => {
      const durationMs = Date.now() - start;
      this.recordTimer(name, durationMs, labels);
      return durationMs;
    };
  }

  getTimer(name: MetricTimerName, labels?: Record<string, string>): TimerStats {
    const key = this.formatKey(name, labels);
    const t = this.timers.get(key);
    if (!t || t.count === 0) {
      return { count: 0, sumMs: 0, avgMs: 0, minMs: 0, maxMs: 0 };
    }
    return {
      count: t.count,
      sumMs: t.sumMs,
      avgMs: Math.round(t.sumMs / t.count),
      minMs: t.minMs,
      maxMs: t.maxMs,
    };
  }

  snapshot() {
    const counters: Record<string, number> = {};
    for (const [k, v] of this.counters.entries()) {
      counters[k] = v;
    }

    const timers: Record<string, TimerStats> = {};
    for (const [k, v] of this.timers.entries()) {
      timers[k] = {
        count: v.count,
        sumMs: v.sumMs,
        avgMs: Math.round(v.sumMs / v.count),
        minMs: v.minMs,
        maxMs: v.maxMs,
      };
    }

    return { counters, timers };
  }

  reset(): void {
    this.counters.clear();
    this.timers.clear();
  }
}

export const metrics = new MetricsRegistry();
