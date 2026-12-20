import * as React from "react";

/**
 * The current time, moved on every half minute, so deadlines drop off and countdowns drain while
 * a screen is open.
 */
export function useNow(): Date {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}
