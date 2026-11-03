import { z } from "zod";

export const workerHeartbeatStatusSchema = z.enum(["ok", "missing", "expired"]);
export type WorkerHeartbeatStatus = z.infer<typeof workerHeartbeatStatusSchema>;

export const workerHeartbeatSchema = z.object({
  status: workerHeartbeatStatusSchema,
  lastHeartbeat: z.string().nullable(),
  workerId: z.string().nullable().optional(),
});
export type WorkerHeartbeat = z.infer<typeof workerHeartbeatSchema>;

/** Shape returned by the API `GET /health` endpoint (M14-T04). */
export const healthStatusSchema = z.object({
  status: z.enum(["ok", "degraded", "down"]),
  api: z.boolean(),
  postgres: z.boolean(),
  redis: z.boolean(),
  worker: workerHeartbeatSchema,
  // Backward compatibility alias for database check
  db: z.boolean(),
  uptimeSeconds: z.number(),
  timestamp: z.string(),
});
export type HealthStatus = z.infer<typeof healthStatusSchema>;
