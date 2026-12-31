import type { Insights, InsightsHour, Pitch } from "@footconnect/shared";
import { formatAlgiersMediumDate, formatAlgiersShortDate, getWeekBoundaries } from "./formatTime";
import { DAYS_OF_WEEK } from "./operatingHours";

/** The periods Insights offers, in the order of its list. */
export const INSIGHTS_PERIODS = [
  { value: "this-week", label: "This week" },
  { value: "this-month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "last-3-months", label: "Last 3 months" },
] as const;
export type InsightsPeriod = (typeof INSIGHTS_PERIODS)[number]["value"];

/** The Insights route's search params, so going back keeps the choice. Without them: This month, every Pitch. */
export interface InsightsSearch {
  period?: InsightsPeriod;
  pitchId?: string;
}

/**
 * `validateSearch` for `/insights`: a period it knows and a non-empty Pitch id. The rest is set to undefined
 * rather than left out, because the router lays the result over the address as it was typed.
 */
export function parseInsightsSearch(search: Record<string, unknown>): InsightsSearch {
  return {
    period: INSIGHTS_PERIODS.find(({ value }) => value === search.period)?.value,
    pitchId: typeof search.pitchId === "string" && search.pitchId !== "" ? search.pitchId : undefined,
  };
}

/** First and last day (YYYY-MM-DD), both included. */
export interface InsightsDays {
  startDay: string;
  endDay: string;
}

/** The Algiers days of a period. "Last" months are whole ones, before the month of `today`. */
export function insightsDays(period: InsightsPeriod, today: string): InsightsDays {
  if (period === "this-week") {
    const { days } = getWeekBoundaries(new Date(`${today}T12:00:00+01:00`));
    return { startDay: days[0]!.dateStr, endDay: days[6]!.dateStr };
  }
  const [from, to] = { "this-month": [0, 1], "last-month": [-1, 0], "last-3-months": [-3, 0] }[period] as [number, number];
  const [year, month] = today.split("-").map(Number) as [number, number];
  /** The day before the first of a month is the last of the one before it. */
  const dayInMonth = (offset: number, day: number) => new Date(Date.UTC(year, month - 1 + offset, day)).toISOString().slice(0, 10);
  return { startDay: dayInMonth(from, 1), endDay: dayInMonth(to, 0) };
}

/** "1 Jan – 31 Jan 2027". */
export function periodLabel({ startDay, endDay }: InsightsDays): string {
  const start = startDay.slice(0, 4) === endDay.slice(0, 4) ? formatAlgiersShortDate(startDay) : formatAlgiersMediumDate(startDay);
  return `${start} – ${formatAlgiersMediumDate(endDay)}`;
}

/** "+8%" or "−1 point". The sign carries the direction, never colour alone. Null: nothing to compare with. */
export function changeLabel(change: number | null | undefined, unit: "percent" | "points"): string | null {
  if (change === null || change === undefined) return null;
  if (change === 0) return "No change";
  const size = Math.abs(change);
  return `${change > 0 ? "+" : "−"}${size}${unit === "percent" ? "%" : size === 1 ? " point" : " points"}`;
}

/** "41 min" or "2 h 5 min". */
export function answerTimeLabel(minutes: number): string {
  if (minutes < 1) return "less than a minute";
  const hours = Math.floor(minutes / 60);
  return [hours > 0 && `${hours} h`, minutes % 60 > 0 && `${minutes % 60} min`].filter(Boolean).join(" ");
}

/** One hour of the day across the week. */
export interface HourRow {
  hour: number;
  /** "18:00". */
  time: string;
  /** Sunday to Saturday. Null where the Pitches are never open. */
  cells: (InsightsHour | null)[];
}

/** The hours that are open on some day, from the earliest. */
export function weekHours(hours: readonly InsightsHour[]): HourRow[] {
  const open = [...new Set(hours.map((cell) => cell.hour))].sort((a, b) => a - b);
  return open.map((hour) => ({
    hour,
    time: `${String(hour).padStart(2, "0")}:00`,
    cells: DAYS_OF_WEEK.map((_, day) => hours.find((cell) => cell.hour === hour && cell.dayOfWeek === day) ?? null),
  }));
}

const inHours = (minutes: number) => Number((minutes / 60).toFixed(1));

/** What occupancy is made of: "412 of 896 open hours". */
export function openHoursLabel({ bookedMinutes, openMinutes }: Pick<InsightsHour, "bookedMinutes" | "openMinutes">): string {
  if (openMinutes === 0) return "No open hours have passed";
  return `${inHours(bookedMinutes)} of ${inHours(openMinutes)} open hours`;
}

/** "Tuesdays 20:00, 90%, 9 of 10 hours". */
export function hourLabel(day: number, time: string, cell: InsightsHour | null): string {
  const when = `${DAYS_OF_WEEK[day]}s ${time}`;
  if (!cell) return `${when}, closed`;
  if (cell.percent === null) return `${when}, still to come`;
  const open = inHours(cell.openMinutes);
  return `${when}, ${cell.percent}%, ${inHours(cell.bookedMinutes)} of ${open} ${open === 1 ? "hour" : "hours"}`;
}

export interface HourPosition {
  row: number;
  day: number;
}

/** Where a key moves in the week's hours, never past an edge. Null when the key doesn't move there. */
export function moveInHours({ row, day }: HourPosition, key: string, rows: number): HourPosition | null {
  switch (key) {
    case "ArrowRight":
      return { row, day: Math.min(day + 1, 6) };
    case "ArrowLeft":
      return { row, day: Math.max(day - 1, 0) };
    case "ArrowDown":
      return { row: Math.min(row + 1, rows - 1), day };
    case "ArrowUp":
      return { row: Math.max(row - 1, 0), day };
    case "Home":
      return { row, day: 0 };
    case "End":
      return { row, day: 6 };
    default:
      return null;
  }
}

/** Why the Pitches shown can't be full: one with a Buffer never reaches 100%. Null when none has one. */
export function bufferNote(pitches: readonly Pick<Pitch, "id" | "name" | "bufferMinutes">[], pitchId: string | undefined): string | null {
  const names = pitches.filter((p) => (!pitchId || p.id === pitchId) && p.bufferMinutes > 0).map((p) => p.name);
  if (names.length === 0) return null;
  return `The Buffer isn't booked time, so ${new Intl.ListFormat("en-GB").format(names)} can't reach 100%.`;
}

/** Entry Fees or Prices were taken, or are still unpaid. Without any, Insights has no Tournaments line. */
export const hasTournamentMoney = (tournaments: Insights["tournaments"]): tournaments is NonNullable<Insights["tournaments"]> =>
  tournaments !== null && (tournaments.takenAmountMinor > 0 || tournaments.unpaidCount > 0);

/** Nothing to count and nothing before it, as for a new owner, who also sees what will appear. */
export function hasNothingYet({ bookings, requests, tournaments, comparison }: Insights): boolean {
  return bookings.total === 0 && requests.received === 0 && !hasTournamentMoney(tournaments) && comparison === null;
}
