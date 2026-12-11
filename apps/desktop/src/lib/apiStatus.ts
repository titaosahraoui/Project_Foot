import type { HealthStatus } from "@footconnect/shared";

export type ApiStatusTone = "pending" | "ok" | "warning" | "error";

/** Whether the server answers, in words: shown under the sign-in form. */
export function apiStatusLine(health: HealthStatus | undefined, failed: boolean): { label: string; tone: ApiStatusTone } {
  if (!health) return failed ? { label: "Server unreachable", tone: "error" } : { label: "Checking the server", tone: "pending" };
  if (health.status === "ok") return { label: "Server online", tone: "ok" };
  if (health.status === "degraded") return { label: "Server online, some services are slow", tone: "warning" };
  return { label: "Server unavailable", tone: "error" };
}
