/** How long to wait before the next attempt: 5 seconds, doubling each time, up to an hour. */
export function computeBackoffMs(attemptCount: number): number {
  const seconds = 5 * 2 ** Math.max(0, attemptCount - 1);
  return Math.min(3600, seconds) * 1000;
}
