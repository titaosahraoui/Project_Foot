import { useEffect, useState } from "react";
import { msUntilNextTick } from "./formatTime";

/**
 * The current time, updated on every whole minute: enough for a clock that shows hours and minutes.
 * `wakeAt` adds one update at that moment, so a deadline that falls mid-minute takes effect on time.
 */
export function useNow(wakeAt?: Date | string | null): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setTimeout(() => setNow(new Date()), msUntilNextTick(now, wakeAt));
    return () => clearTimeout(timer);
  }, [now, wakeAt]);

  return now;
}
