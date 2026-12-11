import { useEffect, useState } from "react";
import { getTodayBoundaries, msUntilNextAlgiersDay, type DayBoundaries } from "./formatTime";

/** Today in Algiers, updated only at midnight: for pages that need the day, not the minute. */
export function useAlgiersDay(): DayBoundaries {
  const [day, setDay] = useState(() => getTodayBoundaries(new Date()));

  useEffect(() => {
    const timer = setTimeout(() => setDay(getTodayBoundaries(new Date())), msUntilNextAlgiersDay(new Date()) + 1_000);
    return () => clearTimeout(timer);
  }, [day]);

  return day;
}
