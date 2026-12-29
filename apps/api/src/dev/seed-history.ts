import type { DirectBookingStatus, MatchFormat, OfflinePaymentStatus } from "@prisma/client";
import type { PitchKey } from "./seed-world";

/**
 * Three months of Direct Bookings on the core owner's Pitches, so Insights has something to show:
 * empty mornings, full evenings and weekends, and customers who still owe or didn't come. The same
 * on every run. Nothing here touches the database.
 */

export const HISTORY_DAYS = 91;

interface HistoryPitch {
  pitch: PitchKey;
  format: MatchFormat;
  durationMinutes: number;
  /** The hours a Direct Booking can start, far enough apart for the Pitch's Buffer. */
  hours: (dayOfWeek: number) => number[];
}

const HISTORY_PITCHES: readonly HistoryPitch[] = [
  {
    pitch: "hydra",
    format: "FIVE_A_SIDE",
    durationMinutes: 60,
    hours: () => [9, 10.5, 12, 13.5, 15, 16.5, 18, 19.5, 21],
  },
  { pitch: "casbah", format: "FIVE_A_SIDE", durationMinutes: 60, hours: () => [18, 19, 20, 21, 22] },
  {
    pitch: "elbiar",
    format: "SEVEN_A_SIDE",
    durationMinutes: 90,
    hours: (dayOfWeek) => (dayOfWeek >= 5 ? [10, 12, 14, 16, 18] : [16, 18, 20]),
  },
];

const CUSTOMERS = ["Karim", "Walid", "Samir (Sonatrach)", "Rédha", "Nassim", "Équipe du lycée", "Fares", "Hakim"];

/** How often the time is taken. The weekend is Friday and Saturday. */
function demand(dayOfWeek: number, hour: number): number {
  const isWeekend = dayOfWeek >= 5;
  if (hour >= 18 && hour < 21.5) return isWeekend || dayOfWeek === 4 ? 0.85 : 0.6;
  if (hour >= 16) return isWeekend ? 0.6 : 0.3;
  return isWeekend ? 0.35 : 0.06;
}

/** From 0 to 1, always the same for the same words. */
function chance(...words: (string | number)[]): number {
  let hash = 2_166_136_261;
  for (const char of words.join(":")) hash = Math.imul(hash ^ char.charCodeAt(0), 16_777_619);
  hash = Math.imul(hash ^ (hash >>> 15), 2_246_822_507);
  hash = Math.imul(hash ^ (hash >>> 13), 3_266_489_909);
  return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32;
}

export interface SeedDirectBooking {
  pitch: PitchKey;
  daysAgo: number;
  /** In Algiers. 19.5 is 19:30. */
  hour: number;
  format: MatchFormat;
  durationMinutes: number;
  customerName: string;
  status: DirectBookingStatus;
  paymentStatus: OfflinePaymentStatus;
}

/** `dayOfWeek` gives the weekday, 0 for Sunday, of a day that many days ago. */
export function directBookingHistory(dayOfWeek: (daysAgo: number) => number): SeedDirectBooking[] {
  const history: SeedDirectBooking[] = [];
  for (let daysAgo = HISTORY_DAYS; daysAgo >= 1; daysAgo -= 1) {
    const weekday = dayOfWeek(daysAgo);
    for (const { pitch, format, durationMinutes, hours } of HISTORY_PITCHES) {
      for (const hour of hours(weekday)) {
        const roll = (what: string) => chance(what, pitch, daysAgo, hour);
        if (roll("taken") > demand(weekday, hour)) continue;
        const came = roll("came") > 0.04;
        const payment = roll("payment");
        // Most of what is owed gets paid within the month.
        const owes = payment < (daysAgo <= 14 ? 0.12 : 0.02);
        history.push({
          pitch,
          daysAgo,
          hour,
          format,
          durationMinutes,
          customerName: CUSTOMERS[Math.floor(roll("customer") * CUSTOMERS.length)]!,
          status: came ? "BOOKED" : "DID_NOT_COME",
          paymentStatus: owes ? "UNPAID" : !came || payment > 0.96 ? "WAIVED" : "PAID_AT_VENUE",
        });
      }
    }
  }
  return history;
}
