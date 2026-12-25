/**
 * The rules behind Stadium's motion and haptics. Every spring, bounce, count-up, pulse and entrance animation
 * goes through one of these, so Reduce Motion turns them all off in one place. The components in
 * `components/stadium/motion.tsx` read the system setting and pass it in.
 */

/** How big a pressed thing is: a small bounce down, or full size with Reduce Motion. */
export function pressScale({
  pressed,
  reduceMotion,
  scaleTo,
}: {
  pressed: boolean;
  reduceMotion: boolean;
  scaleTo: number;
}): number {
  return pressed && !reduceMotion ? scaleTo : 1;
}

/** Where a spring or a clock goes, and whether it moves there or jumps. */
export function springTarget(value: number, reduceMotion: boolean): { value: number; animated: boolean } {
  return { value, animated: !reduceMotion };
}

/** Where a number that counts up starts when its screen gives no start: a few percent below the end. */
export function countUpFrom(to: number): number {
  if (to <= 0) return 0;
  return Math.max(0, to - Math.max(20, Math.round(to * 0.08)));
}

/**
 * The first number a count-up shows: its start, so the end (and anything waiting for the count to
 * land) never flashes first. With Reduce Motion it is the end at once.
 */
export function countUpStart({
  to,
  from,
  reduceMotion,
}: {
  to: number | null;
  from?: number;
  reduceMotion: boolean;
}): number | null {
  if (to === null || reduceMotion) return to;
  return from ?? countUpFrom(to);
}

/** The number to show `elapsedMs` into a count, easing out. With Reduce Motion it is the end at once. */
export function countUpValue({
  from,
  to,
  elapsedMs,
  durationMs,
  reduceMotion,
}: {
  from: number;
  to: number;
  elapsedMs: number;
  durationMs: number;
  reduceMotion: boolean;
}): number {
  if (reduceMotion || durationMs <= 0 || elapsedMs >= durationMs) return to;
  const progress = Math.max(0, elapsedMs) / durationMs;
  const eased = 1 - Math.pow(1 - progress, 3);
  return Math.round(from + (to - from) * eased);
}

const ENTRANCE_STEP_MS = 60;
const ENTRANCE_MAX_MS = 360;

/** How long item `index` of a list waits before it slides in. No wait with Reduce Motion. */
export function entranceDelayMs(index: number, reduceMotion: boolean): number {
  if (reduceMotion) return 0;
  return Math.min(Math.max(0, index) * ENTRANCE_STEP_MS, ENTRANCE_MAX_MS);
}

/** Runs a haptic unless Reduce Motion is on: with it on, haptics do nothing too. Returns whether it ran. */
export function runHaptic(reduceMotion: boolean, fire: () => void): boolean {
  if (reduceMotion) return false;
  fire();
  return true;
}

/** The LIVE dot's pulse: it dims and brightens, or holds still with Reduce Motion. */
export function pulseOpacity(reduceMotion: boolean): { from: number; to: number; animated: boolean } {
  return reduceMotion ? { from: 1, to: 1, animated: false } : { from: 1, to: 0.25, animated: true };
}
