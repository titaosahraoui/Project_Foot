import { formatAlgiersTime } from "@/lib/formatTime";
import { useNow } from "@/lib/useNow";

/** The time in Algiers, the zone every time on the dashboard is shown in. Ticks each minute. */
export function AlgiersClock() {
  const now = useNow();
  return (
    <time dateTime={now.toISOString()} className="text-sm whitespace-nowrap text-muted-foreground tabular-nums">
      {formatAlgiersTime(now)} in Algiers
    </time>
  );
}
