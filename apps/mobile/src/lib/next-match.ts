/** The earliest SCHEDULED match. A cancelled match is never the next one. */
export function nextScheduledMatch<T extends { status: string; startAt: string }>(matches: readonly T[]): T | undefined {
  let next: T | undefined;
  for (const match of matches) {
    if (match.status !== "SCHEDULED") continue;
    if (!next || Date.parse(match.startAt) < Date.parse(next.startAt)) next = match;
  }
  return next;
}

/** The earliest SCHEDULED matches, soonest first, up to `count`. */
export function nextScheduledMatches<T extends { status: string; startAt: string }>(matches: readonly T[], count: number): T[] {
  return matches
    .filter((m) => m.status === "SCHEDULED")
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))
    .slice(0, count);
}
