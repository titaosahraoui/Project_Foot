/** Days in Algiers, such as 2026-01-31. Algiers is UTC+1 all year. */
const ALGIERS_OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const toDay = (utcMidnight: number) => new Date(utcMidnight).toISOString().slice(0, 10);
export const addDays = (day: string, days: number) => toDay(Date.parse(day) + days * DAY_MS);
/** Midnight in Algiers, when the day starts. */
export const startOfDay = (day: string) => new Date(Date.parse(day) - ALGIERS_OFFSET_MS);
/** The day a time falls on. */
export const dayOf = (time: Date) => toDay(time.getTime() + ALGIERS_OFFSET_MS);
