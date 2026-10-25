import { describe, expect, it } from "vitest";
import { computeHealthStatus } from "./health.service";

describe("computeHealthStatus (M14-T04)", () => {
  it("is ok when api, postgres, redis, and lifecycle worker are all healthy", () => {
    expect(
      computeHealthStatus({
        api: true,
        postgres: true,
        redis: true,
        workerStatus: "ok",
      }),
    ).toBe("ok");
  });

  it("is degraded when worker is missing, without marking database down", () => {
    const status = computeHealthStatus({
      api: true,
      postgres: true,
      redis: true,
      workerStatus: "missing",
    });
    expect(status).toBe("degraded");
  });

  it("is degraded when worker heartbeat has expired", () => {
    const status = computeHealthStatus({
      api: true,
      postgres: true,
      redis: true,
      workerStatus: "expired",
    });
    expect(status).toBe("degraded");
  });

  it("is degraded when redis is down but postgres and worker are ok", () => {
    expect(
      computeHealthStatus({
        api: true,
        postgres: true,
        redis: false,
        workerStatus: "ok",
      }),
    ).toBe("degraded");
  });

  it("is down when postgres database is down", () => {
    expect(
      computeHealthStatus({
        api: true,
        postgres: false,
        redis: true,
        workerStatus: "ok",
      }),
    ).toBe("down");
  });

  it("is down when both database and redis are down", () => {
    expect(
      computeHealthStatus({
        api: true,
        postgres: false,
        redis: false,
        workerStatus: "missing",
      }),
    ).toBe("down");
  });

  it("supports legacy positional arguments for backward compatibility", () => {
    expect(computeHealthStatus(true, true)).toBe("ok");
    expect(computeHealthStatus(true, false)).toBe("degraded");
    expect(computeHealthStatus(false, false)).toBe("down");
  });
});
