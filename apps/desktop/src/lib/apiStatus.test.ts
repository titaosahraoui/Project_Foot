import { describe, expect, it } from "vitest";
import type { HealthStatus } from "@footconnect/shared";
import { apiStatusLine } from "./apiStatus";

describe("apiStatusLine", () => {
  it("says whether the server is reachable, in words", () => {
    expect(apiStatusLine(undefined, false)).toEqual({ label: "Checking the server", tone: "pending" });
    expect(apiStatusLine(undefined, true)).toEqual({ label: "Server unreachable", tone: "error" });
    expect(apiStatusLine({ status: "ok" } as HealthStatus, false)).toEqual({ label: "Server online", tone: "ok" });
    expect(apiStatusLine({ status: "degraded" } as HealthStatus, false)).toEqual({
      label: "Server online, some services are slow",
      tone: "warning",
    });
    expect(apiStatusLine({ status: "down" } as HealthStatus, false)).toEqual({ label: "Server unavailable", tone: "error" });
  });

  it("says unreachable when a later check fails, even after an earlier one succeeded", () => {
    expect(apiStatusLine({ status: "ok" } as HealthStatus, true)).toEqual({ label: "Server unreachable", tone: "error" });
  });
});
