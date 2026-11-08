import type { BufferMinutes, LeadTimeMinutes } from "@footconnect/shared";

export const AMENITY_OPTIONS = [
  "SHOWERS",
  "LIGHTING",
  "PARKING",
  "LOCKERS",
  "CHANGING_ROOMS",
  "WIFI",
  "CAFE",
] as const;

export const BUFFER_OPTIONS: Array<{ value: BufferMinutes; label: string }> = [
  { value: 0, label: "0 minutes (No buffer — Default)" },
  { value: 5, label: "5 minutes" },
  { value: 10, label: "10 minutes" },
  { value: 15, label: "15 minutes" },
  { value: 20, label: "20 minutes" },
  { value: 25, label: "25 minutes" },
  { value: 30, label: "30 minutes" },
  { value: 45, label: "45 minutes" },
  { value: 60, label: "60 minutes (1 hour)" },
];

export const LEAD_TIME_OPTIONS: Array<{ value: LeadTimeMinutes; label: string }> = [
  { value: 0, label: "0 minutes (Instant booking permitted)" },
  { value: 30, label: "30 minutes" },
  { value: 60, label: "60 minutes (1 hour)" },
  { value: 120, label: "120 minutes (2 hours — Default)" },
  { value: 180, label: "180 minutes (3 hours)" },
  { value: 240, label: "240 minutes (4 hours)" },
  { value: 360, label: "360 minutes (6 hours)" },
  { value: 720, label: "720 minutes (12 hours)" },
  { value: 1440, label: "1,440 minutes (24 hours)" },
  { value: 2880, label: "2,880 minutes (48 hours)" },
];

/**
 * Returns YYYY-MM-DD in Africa/Algiers timezone (UTC+1).
 */
export function getAlgiersTodayYmd(date: Date = new Date()): string {
  // Use Intl to format as YYYY-MM-DD in Africa/Algiers
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Algiers",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}
