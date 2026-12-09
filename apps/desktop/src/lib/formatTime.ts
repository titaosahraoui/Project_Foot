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
