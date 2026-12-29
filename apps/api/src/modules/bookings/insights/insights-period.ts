/** Days in Algiers, such as 2026-01-31. The last one is included. */
export interface Period {
  startDay: string;
  endDay: string;
}

/** Algiers is UTC+1 all year. */
const ALGIERS_OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const toDay = (utcMidnight: number) => new Date(utcMidnight).toISOString().slice(0, 10);
export const addDays = (day: string, days: number) => toDay(Date.parse(day) + days * DAY_MS);
/** Midnight in Algiers, when the day starts. */
export const startOfDay = (day: string) => new Date(Date.parse(day) - ALGIERS_OFFSET_MS);
/** The day a time falls on. */
export const dayOf = (time: Date) => toDay(time.getTime() + ALGIERS_OFFSET_MS);
const daysIn = ({ startDay, endDay }: Period) => (Date.parse(endDay) - Date.parse(startDay)) / DAY_MS + 1;

/** Whole months, first day to last: how many. Otherwise 0. */
function wholeMonths({ startDay, endDay }: Period): number {
  const start = new Date(startDay);
  const next = new Date(addDays(endDay, 1));
  if (start.getUTCDate() !== 1 || next.getUTCDate() !== 1) return 0;
  return (next.getUTCFullYear() - start.getUTCFullYear()) * 12 + next.getUTCMonth() - start.getUTCMonth();
}

/** The days of the period that have come, today included. Null before it starts. */
export function daysSoFar(period: Period, now: Date): Period | null {
  const today = dayOf(now);
  if (today < period.startDay) return null;
  return { startDay: period.startDay, endDay: today < period.endDay ? today : period.endDay };
}

/**
 * What the period is compared with: as many days as have come, from the start of the period before.
 * On 12 January, January is compared with 1 to 12 December. Whole months follow whole months. When
 * those are shorter, it starts earlier, so it never has fewer days and never overlaps the period.
 */
export function periodBefore(period: Period, now: Date): Period | null {
  const soFar = daysSoFar(period, now);
  if (!soFar) return null;
  const start = new Date(period.startDay);
  const months = wholeMonths(period);
  const before = months
    ? toDay(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - months, 1))
    : addDays(period.startDay, -daysIn(period));
  const latest = addDays(period.startDay, -daysIn(soFar));
  const startDay = before < latest ? before : latest;
  return { startDay, endDay: addDays(startDay, daysIn(soFar) - 1) };
}
