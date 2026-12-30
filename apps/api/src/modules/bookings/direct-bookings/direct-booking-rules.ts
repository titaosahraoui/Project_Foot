import {
  DIRECT_BOOKING_CUSTOMER_KEPT_MONTHS,
  type DirectBookingClash,
  type DirectBookingWarning,
  type PitchDetail,
} from "@footconnect/shared";
import type { RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as pitchesService from "../../pitches/pitches.service";
import * as tournamentsService from "../../tournaments/tournaments.service";
import { findBlockingBookings } from "../bookings.repository";
import { findBlockingDirectBookings } from "./direct-bookings.repository";

/** What a Direct Booking and a Weekly Booking have in common. Tournaments read the calendar the same way. */

const MINUTE_MS = 60 * 1000;

export const minutesBetween = (startAt: Date, endAt: Date) =>
  (endAt.getTime() - startAt.getTime()) / MINUTE_MS;
export const addMinutes = (date: Date, minutes: number) =>
  new Date(date.getTime() + minutes * MINUTE_MS);

export function assertOwner(isOwner: boolean): void {
  if (!isOwner) {
    throw new HttpError(403, "Only the Pitch Owner can manage its Direct Bookings", "FORBIDDEN");
  }
}

export function assertFromToday(startAt: Date, now: Date): void {
  if (startAt < pitchesService.startOfAlgiersDay(now)) {
    throw new HttpError(422, "A Direct Booking can't start before today", "CONDITIONS_VIOLATION");
  }
}

/** Direct Bookings that ended by then no longer keep their customer's details. */
export function customerCutoff(now: Date): Date {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - DIRECT_BOOKING_CUSTOMER_KEPT_MONTHS);
  return cutoff;
}

/** An edit can't bring back details that were erased. */
export function assertCustomerKept(
  endAt: Date,
  details: { customerName?: string; customerPhone?: string | null; note?: string | null },
  now: Date,
): void {
  if (endAt <= customerCutoff(now) && (details.customerName || details.customerPhone || details.note)) {
    throw new HttpError(
      422,
      `A customer's details are kept for ${DIRECT_BOOKING_CUSTOMER_KEPT_MONTHS} months`,
      "CONDITIONS_VIOLATION",
    );
  }
}

export interface TakenTime {
  id: string;
  kind: DirectBookingClash["kind"];
  startAt: Date;
  endAt: Date;
}

/** What has time on the Pitch between from and to, or ends in the Buffer before. */
export async function readCalendar(
  pitch: PitchDetail,
  from: Date,
  to: Date,
  { exceptId, tx }: { exceptId?: string; tx?: RepositoryContext } = {},
): Promise<TakenTime[]> {
  const near = { from: addMinutes(from, -pitch.bufferMinutes), to };
  const [bookings, directBookings, tournamentMatches, closures] = await Promise.all([
    findBlockingBookings({ pitchId: pitch.id, ...near }, tx),
    findBlockingDirectBookings({ pitchIds: [pitch.id], ...near, exceptId }, tx),
    tournamentsService.findHeldTimes({ pitchIds: [pitch.id], ...near }, tx),
    pitchesService.findActivePitchBlocks(pitch.id, from, to, tx),
  ]);
  return [
    ...bookings.map((b) => ({ ...b, kind: "BOOKING" as const })),
    ...directBookings.map((b) => ({ ...b, kind: "DIRECT_BOOKING" as const })),
    ...tournamentMatches.map((m) => ({ ...m, kind: "TOURNAMENT_MATCH" as const })),
    ...closures.map((c) => ({
      id: c.id,
      kind: "CLOSURE" as const,
      startAt: new Date(c.startAt),
      endAt: new Date(c.endAt),
    })),
  ];
}

/** Everything that already has this time, or else what the owner should know before they take it. */
export function findObstacles(
  pitch: PitchDetail,
  calendar: TakenTime[],
  startAt: Date,
  endAt: Date,
): { clashes: DirectBookingClash[]; warnings: DirectBookingWarning[] } {
  const before = calendar.filter((t) => t.startAt < endAt);
  const clashes = before
    .filter((t) => t.endAt > startAt)
    .map(({ kind, id, ...t }) => ({
      kind,
      id,
      startAt: t.startAt.toISOString(),
      endAt: t.endAt.toISOString(),
    }));
  if (clashes.length > 0) return { clashes, warnings: [] };
  const warnings: DirectBookingWarning[] = [];
  if (!pitchesService.isWithinOperatingHours(pitch, startAt, endAt)) warnings.push("OUTSIDE_OPERATING_HOURS");
  const bufferStart = addMinutes(startAt, -pitch.bufferMinutes);
  if (before.some((t) => t.kind !== "CLOSURE" && t.endAt > bufferStart)) warnings.push("INSIDE_BUFFER");
  return { clashes, warnings };
}
