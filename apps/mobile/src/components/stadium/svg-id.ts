import * as React from "react";

/** An id for a drawing's gradient. Each drawing needs its own: on web they are global to the page. */
export function useSvgId(prefix: string): string {
  return `${prefix}-${React.useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
}
