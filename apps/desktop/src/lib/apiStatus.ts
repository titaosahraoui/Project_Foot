import type { HealthStatus } from "@footconnect/shared";

export type ApiStatusTone = "pending" | "ok" | "warning" | "error";

/** Whether the server answers, in words: shown under the sign-in form. */
export function apiStatusLine(health: HealthStatus | undefined, failed: boolean): { label: string; tone: ApiStatusTone } {
  // A failed check wins over an older success: the query keeps its last data when a refetch fails.
  if (failed) return { label: "Server unreachable", tone: "error" };
  if (!health) return { label: "Checking the server", tone: "pending" };
  if (health.status === "ok") return { label: "Server online", tone: "ok" };
  if (health.status === "degraded") return { label: "Server online, some services are slow", tone: "warning" };
  return { label: "Server unavailable", tone: "error" };
}
