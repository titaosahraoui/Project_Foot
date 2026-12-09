import { useQuery } from "@tanstack/react-query";
import { cn } from "cn";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";

/** One line saying whether the API, its database and Redis are up. Shown on the sign-in screen. */
export function ApiStatus() {
  const { data, isLoading, isError } = useQuery({
    queryKey: queryKeys.health(),
    queryFn: () => api.health(),
    retry: false,
  });

  if (isLoading) return <span className="font-mono text-xs text-muted-foreground">checking API…</span>;
  if (isError || !data) return <span className="font-mono text-xs text-destructive">API unreachable</span>;

  const tone = data.status === "ok" ? "text-success" : data.status === "degraded" ? "text-warning" : "text-destructive";
  return (
    <span className={cn("font-mono text-xs font-medium", tone)}>
      LIVE SYSTEM: {data.status.toUpperCase()} · DB {data.db ? "✓" : "✗"} · REDIS {data.redis ? "✓" : "✗"}
    </span>
  );
}
