import { minutesToTimeString } from "@footconnect/shared";

/** Every time on the dashboard is shown in Algiers, whatever zone the venue PC is set to. */
export const ALGIERS_TIMEZONE = "Africa/Algiers";

const toDate = (dateOrIso: Date | string) => (typeof dateOrIso === "string" ? new Date(dateOrIso) : dateOrIso);

/** 24h Algiers time: "18:00". */
export function formatAlgiersTime(dateOrIso: Date | string): string {
  return toDate(dateOrIso).toLocaleTimeString("en-GB", {
    timeZone: ALGIERS_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/** Algiers date: "Sun, Aug 23". */
export function formatAlgiersDate(dateOrIso: Date | string): string {
  return toDate(dateOrIso).toLocaleDateString("en-US", {
    timeZone: ALGIERS_TIMEZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/** Algiers date and time: "Sun, Aug 23, 18:00". */
export function formatAlgiersDateTime(dateOrIso: Date | string): string {
  const d = toDate(dateOrIso);
  return `${formatAlgiersDate(d)}, ${formatAlgiersTime(d)}`;
}

/** A kick-off in few words: "Tue 20:00" within the next 6 days, then "Tue, Jan 12, 20:00". */
export function formatAlgiersKickOff(startAt: Date | string, now: Date): string {
  const start = toDate(startAt);
  const isNear = start.getTime() - now.getTime() < 6 * 86_400_000;
  return isNear ? `${formatAlgiersDate(start).slice(0, 3)} ${formatAlgiersTime(start)}` : formatAlgiersDateTime(start);
}

const mediumDateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeZone: ALGIERS_TIMEZONE,
});

/** Algiers calendar date in medium style: "23 Aug 2026". */
export function formatAlgiersMediumDate(dateOrIso: Date | string): string {
  return mediumDateFormat.format(toDate(dateOrIso));
}

const shortDateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: ALGIERS_TIMEZONE });

/** Algiers day and month, for dates that share a weekday: "23 Aug". */
export function formatAlgiersShortDate(dateOrIso: Date | string): string {
  return shortDateFormat.format(toDate(dateOrIso));
}

/** The Algiers calendar date as YYYY-MM-DD (the en-CA format). */
function algiersDateString(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ALGIERS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export interface DayBoundaries {
  /** Algiers 00:00 as a UTC instant. */
  from: string;
  /** Algiers 23:59:59.999 as a UTC instant. */
  to: string;
  /** The Algiers date, YYYY-MM-DD. */
  dateStr: string;
  /** "Sun, Aug 23". */
  label: string;
}

/** Today in Algiers (fixed UTC+1), from midnight to the last millisecond, whatever zone this PC uses. */
export function getTodayBoundaries(now: Date = new Date()): DayBoundaries {
  const dateStr = algiersDateString(now);
  return {
    from: new Date(`${dateStr}T00:00:00+01:00`).toISOString(),
    to: new Date(`${dateStr}T23:59:59.999+01:00`).toISOString(),
    dateStr,
    label: formatAlgiersDate(new Date(`${dateStr}T12:00:00+01:00`)),
  };
}

export interface DeadlineInfo {
  /** "Sun, Aug 23, 18:00". */
  formatted: string;
  /** "45m left", "5h 30m left", "2d 3h left" or "Deadline passed". */
  relative: string;
  /** Under four hours left, or passed. */
  isUrgent: boolean;
  isPast: boolean;
}

/** An action deadline as copy, with how long is left. */
export function formatAlgiersDeadline(deadlineIso: string, now: Date = new Date()): DeadlineInfo {
  const formatted = formatAlgiersDateTime(deadlineIso);
  const diffMs = new Date(deadlineIso).getTime() - now.getTime();
  if (diffMs <= 0) return { formatted, relative: "Deadline passed", isUrgent: true, isPast: true };

  const hours = Math.floor(diffMs / 3_600_000);
  const minutes = Math.floor((diffMs % 3_600_000) / 60_000);
  const relative =
    hours > 24
      ? `${Math.floor(hours / 24)}d ${hours % 24}h left`
      : hours > 0
        ? `${hours}h ${minutes}m left`
        : `${minutes}m left`;
  return { formatted, relative, isUrgent: hours < 4, isPast: false };
}

const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const DAY_MS = 86_400_000;

export interface WeekDayInfo {
  /** 0 is Sunday, 6 is Saturday. */
  dayOfWeek: number;
  /** YYYY-MM-DD. */
  dateStr: string;
  /** "Sun". */
  dayLabel: string;
  /** "Sep 13". */
  dateLabel: string;
  /** "Sunday, Sep 13". */
  fullLabel: string;
}

export interface WeekBoundaries {
  /** Sunday 00:00 in Algiers as a UTC instant. */
  from: string;
  /** Saturday 23:59:59.999 in Algiers as a UTC instant. */
  to: string;
  /** "Sep 13 – Sep 19, 2026". */
  weekLabel: string;
  days: WeekDayInfo[];
}

/** The Algiers week (Sunday to Saturday) holding `now`, moved by `weekOffset` weeks. */
export function getWeekBoundaries(now: Date = new Date(), weekOffset = 0): WeekBoundaries {
  // The Algiers calendar date, as a UTC midnight so day arithmetic ignores this PC's zone.
  const todayUtcMidnight = new Date(`${algiersDateString(now)}T00:00:00.000Z`);
  const sundayMs = todayUtcMidnight.getTime() + (weekOffset * 7 - todayUtcMidnight.getUTCDay()) * DAY_MS;

  const days: WeekDayInfo[] = SHORT_DAYS.map((dayLabel, dayOfWeek) => {
    const dateStr = new Date(sundayMs + dayOfWeek * DAY_MS).toISOString().slice(0, 10);
    const noon = new Date(`${dateStr}T12:00:00+01:00`);
    return {
      dayOfWeek,
      dateStr,
      dayLabel,
      dateLabel: noon.toLocaleDateString("en-US", { timeZone: ALGIERS_TIMEZONE, month: "short", day: "numeric" }),
      fullLabel: noon.toLocaleDateString("en-US", { timeZone: ALGIERS_TIMEZONE, weekday: "long", month: "short", day: "numeric" }),
    };
  });

  const first = days[0]!;
  const last = days[6]!;
  return {
    from: new Date(`${first.dateStr}T00:00:00+01:00`).toISOString(),
    to: new Date(`${last.dateStr}T23:59:59.999+01:00`).toISOString(),
    weekLabel: `${first.dateLabel} – ${last.dateLabel}, ${first.dateStr.slice(0, 4)}`,
    days,
  };
}

/** Two minutes-of-day as a range: 540 and 1320 are "09:00 – 22:00". */
export function formatTimeRange(startMinute: number, endMinute: number): string {
  return `${minutesToTimeString(startMinute)} – ${minutesToTimeString(endMinute)}`;
}

/** The times a form offers: "00:00" to "23:30". */
export const HALF_HOURS: readonly string[] = Array.from({ length: 48 }, (_, i) => minutesToTimeString(i * 30));

/** A typed Algiers date (YYYY-MM-DD) and time (HH:mm) as an instant: Algiers is UTC+1 all year. */
export function algiersInstant(dateStr: string, timeStr: string): Date {
  return new Date(`${dateStr}T${timeStr}:00+01:00`);
}

/** An instant as the Algiers calendar date (YYYY-MM-DD) and 24h time (HH:mm). */
export function utcIsoToAlgiersLocal(iso: string): { dateStr: string; timeStr: string } {
  const date = new Date(iso);
  return { dateStr: algiersDateString(date), timeStr: formatAlgiersTime(date) };
}

const longDateFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: ALGIERS_TIMEZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** The Algiers day in full: "Thursday 10 December". */
export function formatAlgiersLongDate(dateOrIso: Date | string): string {
  return longDateFormat.format(toDate(dateOrIso));
}

/** Milliseconds until the next whole minute; a full minute when `now` is exactly on one. */
/** Until the next whole minute, or until `wakeAt` when it comes sooner (a deadline that falls mid-minute). */
export function msUntilNextTick(now: Date, wakeAt?: Date | string | null): number {
  const minute = msUntilNextMinute(now);
  if (!wakeAt) return minute;
  const untilWake = new Date(wakeAt).getTime() - now.getTime();
  return untilWake > 0 && untilWake < minute ? untilWake : minute;
}

/** Time left until the next Algiers midnight (fixed UTC+1, so 23:00 UTC): when "today" changes. */
export function msUntilNextAlgiersDay(now: Date): number {
  const day = 86_400_000;
  const sinceMidnight = (now.getTime() + 3_600_000) % day;
  return day - sinceMidnight;
}

export function msUntilNextMinute(now: Date): number {
  return 60_000 - (now.getTime() % 60_000);
}
