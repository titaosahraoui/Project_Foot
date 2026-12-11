import { useEffect, useState } from "react";
import { msUntilNextMinute } from "./formatTime";

/** The current time, updated on every whole minute: enough for a clock that shows hours and minutes. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setTimeout(() => setNow(new Date()), msUntilNextMinute(now));
    return () => clearTimeout(timer);
  }, [now]);

  return now;
}
