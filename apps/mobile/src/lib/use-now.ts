import * as React from "react";

const TICK_MS = 30_000;

/**
 * The current time, moved on every half minute, so deadlines drop off and countdowns drain while
 * a screen is open. It also moves on at `moment` exactly, for what must stop right then.
 */
export function useNow(moment?: string): Date {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const id = setInterval(() => setNow(new Date()), TICK_MS);
    return () => clearInterval(id);
  }, []);
  React.useEffect(() => {
    const left = moment ? Date.parse(moment) - Date.now() : 0;
    if (left <= 0 || left > TICK_MS) return;
    const id = setTimeout(() => setNow(new Date()), left);
    return () => clearTimeout(id);
  }, [moment, now]);
  return now;
}
