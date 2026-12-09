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
