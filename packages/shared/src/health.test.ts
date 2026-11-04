import { describe, expect, it } from "vitest";
import { healthStatusSchema, workerHeartbeatSchema } from "./health";

describe("health schemas (M14-T04)", () => {
  it("validates a healthy system with active worker", () => {
    const raw = {
      status: "ok",
      api: true,
      postgres: true,
      redis: true,
      worker: {
        status: "ok",
        lastHeartbeat: "2026-10-25T17:00:00.000Z",
        workerId: "lifecycle-worker-1",
      },
      db: true,
      uptimeSeconds: 120,
      timestamp: "2026-10-25T17:00:01.000Z",
    };

    const parsed = healthStatusSchema.parse(raw);
    expect(parsed.status).toBe("ok");
    expect(parsed.api).toBe(true);
    expect(parsed.postgres).toBe(true);
    expect(parsed.redis).toBe(true);
    expect(parsed.worker.status).toBe("ok");
    expect(parsed.db).toBe(true);
  });

  it("validates degraded health when worker is missing without marking postgres down", () => {
    const raw = {
      status: "degraded",
      api: true,
      postgres: true,
      redis: true,
      worker: {
        status: "missing",
        lastHeartbeat: null,
      },
      db: true,
      uptimeSeconds: 300,
      timestamp: "2026-10-25T17:05:00.000Z",
    };

    const parsed = healthStatusSchema.parse(raw);
    expect(parsed.status).toBe("degraded");
    expect(parsed.postgres).toBe(true);
    expect(parsed.db).toBe(true);
    expect(parsed.worker.status).toBe("missing");
  });

  it("validates worker heartbeat statuses", () => {
    expect(workerHeartbeatSchema.parse({ status: "ok", lastHeartbeat: "2026-10-25T17:00:00.000Z" }).status).toBe("ok");
    expect(workerHeartbeatSchema.parse({ status: "missing", lastHeartbeat: null }).status).toBe("missing");
    expect(workerHeartbeatSchema.parse({ status: "expired", lastHeartbeat: "2026-10-25T16:00:00.000Z" }).status).toBe("expired");
  });
});
