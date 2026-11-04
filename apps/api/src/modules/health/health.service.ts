import type { HealthStatus, WorkerHeartbeatStatus } from "@footconnect/shared";
import { checkDatabase } from "../../lib/prisma";
import { checkRedis } from "../../lib/redis";
import { getWorkerHeartbeat } from "../../lib/observability";

export interface ComputeHealthParams {
  api?: boolean;
  postgres: boolean;
  redis: boolean;
  workerStatus?: WorkerHeartbeatStatus;
}

/**
 * Pure: derive the overall status from dependency and worker health.
 * Supports both params object and legacy positional arguments for full backward compatibility.
 * A missing worker degrades health without marking database down.
 */
export function computeHealthStatus(
  postgresOrParams: boolean | ComputeHealthParams,
  maybeRedis?: boolean,
  maybeWorkerStatus?: WorkerHeartbeatStatus,
): HealthStatus["status"] {
  let postgres: boolean;
  let redis: boolean;
  let workerStatus: WorkerHeartbeatStatus = "ok";

  if (typeof postgresOrParams === "object") {
    postgres = postgresOrParams.postgres;
    redis = postgresOrParams.redis;
    workerStatus = postgresOrParams.workerStatus ?? "ok";
  } else {
    postgres = postgresOrParams;
    redis = maybeRedis ?? false;
    workerStatus = maybeWorkerStatus ?? "ok";
  }

  // Database failure is critical (API cannot serve transactional mutations)
  if (!postgres) return "down";

  // Redis failure or missing/expired worker heartbeat degrades health
  if (!redis) return "degraded";
  if (workerStatus !== "ok") return "degraded";

  return "ok";
}

/** Probe dependencies, Redis, and lifecycle worker heartbeat and build the health payload. */
export async function getHealth(): Promise<HealthStatus> {
  const [db, redis, worker] = await Promise.all([
    checkDatabase(),
    checkRedis(),
    getWorkerHeartbeat(),
  ]);

  const api = true;
  const status = computeHealthStatus({
    api,
    postgres: db,
    redis,
    workerStatus: worker.status,
  });

  return {
    status,
    api,
    postgres: db,
    redis,
    worker,
    db, // backward compatibility
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}
