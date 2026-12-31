import { ALGIERS_OFFSET_MS } from "./algiers-time";

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The instant shifted to Algiers wall time, read with the UTC getters. */
function algiersWall(ms: number): Date {
  return new Date(ms + ALGIERS_OFFSET_MS);
}

/** Days since the epoch on the Algiers calendar, so two instants compare by Algiers day. */
function algiersDayNumber(ms: number): number {
  return Math.floor((ms + ALGIERS_OFFSET_MS) / DAY_MS);
}

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

function clock(ms: number): string {
  const wall = algiersWall(ms);
  return `${pad(wall.getUTCHours())}:${pad(wall.getUTCMinutes())}`;
}

function dayWords(ms: number, nowMs: number): string {
  const diff = algiersDayNumber(ms) - algiersDayNumber(nowMs);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return dateWords(ms);
}

function dateWords(ms: number): string {
  const wall = algiersWall(ms);
  return `${DAY_NAMES[wall.getUTCDay()]} ${wall.getUTCDate()} ${MONTH_NAMES[wall.getUTCMonth()]}`;
}

/** The Algiers day of a moment, never relative to now: "Sat 12 Dec". */
export function formatDate(iso: string): string {
  return dateWords(Date.parse(iso));
}

/** The Algiers day of a moment, relative to now: "Today", "Tomorrow", "Yesterday" or "Sat 12 Dec". */
export function formatDay(iso: string, now: Date): string {
  return dayWords(Date.parse(iso), now.getTime());
}

/** A moment with its day, in Algiers time on a 24-hour clock: "Tomorrow, 19:00". */
export function formatWhen(iso: string, now: Date): string {
  const ms = Date.parse(iso);
  return `${dayWords(ms, now.getTime())}, ${clock(ms)}`;
}

const FULL_DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** When something stops working: "Expires today at 22:30.", "Expires Sunday." or, a week away, "Expires Fri 18 Dec." */
export function formatExpiry(iso: string, now: Date): string {
  const ms = Date.parse(iso);
  const days = algiersDayNumber(ms) - algiersDayNumber(now.getTime());
  if (days === 0 || days === 1) return `Expires ${days === 0 ? "today" : "tomorrow"} at ${clock(ms)}.`;
  const day = days > 1 && days < 7 ? FULL_DAY_NAMES[algiersWall(ms).getUTCDay()] : formatDay(iso, now);
  return `Expires ${day}.`;
}

/**
 * A range with its day: "Tomorrow, 19:00–20:00". A range that ends on a later Algiers day
 * names both days; one that ends exactly at midnight stays on its first day.
 */
export function formatWhenRange(startIso: string, endIso: string, now: Date): string {
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  const sameDay = algiersDayNumber(startMs) === algiersDayNumber(endMs - 1);
  if (sameDay) return `${formatWhen(startIso, now)}–${clock(endMs)}`;
  return `${formatWhen(startIso, now)} – ${formatWhen(endIso, now)}`;
}

/** The Algiers time alone, on a 24-hour clock: "20:00". */
export function formatClock(iso: string): string {
  return clock(Date.parse(iso));
}

/** A duration in minutes: "60 min". */
export function formatDuration(minutes: number): string {
  return `${minutes} min`;
}

/**
 * A deadline from the API, as words: "Due in 25 min · Today, 21:25" in the last hour,
 * "Due in 46 h · Sun 13 Dec, 19:00" within two days, "By Mon 14 Dec, 20:27" further out,
 * and "Deadline passed · …" once it has passed, never a negative time.
 */
export function formatDue(deadlineIso: string, now: Date): { text: string; passed: boolean } {
  const when = formatWhen(deadlineIso, now);
  const left = Date.parse(deadlineIso) - now.getTime();
  if (left <= 0) return { text: `Deadline passed · ${when}`, passed: true };
  if (left < HOUR_MS) {
    const minutes = Math.min(59, Math.ceil(left / MINUTE_MS));
    return { text: `Due in ${minutes} min · ${when}`, passed: false };
  }
  if (left < 48 * HOUR_MS) {
    return { text: `Due in ${Math.floor(left / HOUR_MS)} h · ${when}`, passed: false };
  }
  return { text: `By ${when}`, passed: false };
}
