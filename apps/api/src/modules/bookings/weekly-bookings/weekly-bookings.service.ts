import {
  WEEKLY_BOOKING_ENDING_DATES,
  WEEKLY_BOOKING_MAX_WEEKS,
  type CheckExtendWeeklyBookingInput,
  type CheckWeeklyBookingPayload,
  type CreateWeeklyBookingPayload,
  type EndingWeeklyBookings,
  type ExtendWeeklyBookingPayload,
  type PitchDetail,
  type UpdateWeeklyBookingInput,
  type WeeklyBooking,
  type WeeklyBookingCheck,
} from "@footconnect/shared";
import {
  hashIdempotencyRequest,
  readIdempotentResult,
  storeIdempotentResult,
} from "../../../lib/idempotency";
import { logLifecycleTransition } from "../../../lib/observability";
import { withTransaction, type RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as pitchesService from "../../pitches/pitches.service";
import {
  addMinutes,
  assertCustomerKept,
  assertFromToday,
  assertOwner,
  findObstacles,
  minutesBetween,
  readCalendar,
} from "../direct-bookings/direct-booking-rules";
import {
  createDirectBookings,
  findDirectBookingById,
  updateUnpaidWeeklyDates,
} from "../direct-bookings/direct-bookings.repository";
import { addDays, dayOf, startOfDay } from "../insights/insights-period";
import * as repo from "./weekly-bookings.repository";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MINUTES = 7 * 24 * 60;

const weekdayOf = (day: string) => new Date(day).getUTCDay();
const endDayOf = (record: repo.WeeklyBookingRecord) => record.endDay.toISOString().slice(0, 10);

function toWeeklyBooking(record: repo.WeeklyBookingRecord): WeeklyBooking {
  return {
    id: record.id,
    pitchId: record.pitchId,
    dayOfWeek: record.dayOfWeek,
    startMinute: record.startMinute,
    durationMinutes: record.durationMinutes,
    endDay: endDayOf(record),
    gameOptionId: record.gameOptionId,
    format: record.format,
    priceAmountMinor: record.priceAmountMinor,
    currency: record.currency as "DZD",
    customerName: record.customerName,
    customerPhone: record.customerPhone,
    note: record.note,
    stoppedAt: record.stoppedAt?.toISOString() ?? null,
    datesLeft: record._count.directBookings,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

async function requireOwned(
  ownerId: string,
  id: string,
  now: Date,
  tx?: RepositoryContext,
): Promise<repo.WeeklyBookingRecord> {
  const record = await repo.findWeeklyBookingById(id, now, tx);
  if (!record) throw new HttpError(404, "Weekly Booking not found", "NOT_FOUND");
  assertOwner(await pitchesService.isPitchOwner(record.pitchId, ownerId, tx));
  return record;
}

interface Time {
  startAt: Date;
  endAt: Date;
}

/** `first` and every week after it, until the end of `endDay`. */
function datesUntil(first: Date, durationMinutes: number, endDay: string, now: Date): Time[] {
  if (endDay > addDays(dayOf(now), WEEKLY_BOOKING_MAX_WEEKS * 7)) {
    throw new HttpError(
      422,
      `A Weekly Booking ends at most ${WEEKLY_BOOKING_MAX_WEEKS} weeks from today`,
      "CONDITIONS_VIOLATION",
    );
  }
  const dates: Time[] = [];
  const end = startOfDay(addDays(endDay, 1));
  for (let startAt = first; startAt < end; startAt = addMinutes(startAt, WEEK_MINUTES)) {
    dates.push({ startAt, endAt: addMinutes(startAt, durationMinutes) });
  }
  if (dates.length === 0) {
    throw new HttpError(422, "The end day comes before the next date", "CONDITIONS_VIOLATION");
  }
  return dates;
}

/** Only the caller that holds the Pitch's lock can rely on it (ADR 0011). */
async function checkDates(pitch: PitchDetail, dates: Time[], tx?: RepositoryContext): Promise<WeeklyBookingCheck> {
  const calendar = await readCalendar(pitch, dates[0]!.startAt, dates.at(-1)!.endAt, { tx });
  return {
    dates: dates.map(({ startAt, endAt }) => ({
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      ...findObstacles(pitch, calendar, startAt, endAt),
    })),
  };
}

/** The dates to save. Refuses all of them, with the list, if one has something the owner hasn't agreed to. */
function agreedDates(
  check: WeeklyBookingCheck,
  { leaveOut, acceptWarnings }: { leaveOut: string[]; acceptWarnings: boolean },
): WeeklyBookingCheck["dates"] {
  const left = new Set(leaveOut.map((startAt) => new Date(startAt).toISOString()));
  const dates = check.dates.filter((date) => !left.has(date.startAt));
  if (dates.length === 0) {
    throw new HttpError(422, "Every date is left out", "CONDITIONS_VIOLATION");
  }
  if (dates.some((date) => date.clashes.length > 0)) {
    throw new HttpError(409, "Something already has some of these dates", "INVENTORY_CONFLICT", check);
  }
  if (!acceptWarnings && dates.some((date) => date.warnings.length > 0)) {
    throw new HttpError(
      422,
      "Some of these dates are outside Operating Hours or inside a Buffer",
      "CONDITIONS_VIOLATION",
      check,
    );
  }
  return dates;
}

/** The dates of a new one, and the Game Option they copy. */
async function planNew(
  pitch: PitchDetail,
  { first, endDay }: CheckWeeklyBookingPayload,
  now: Date,
  tx?: RepositoryContext,
) {
  const option = first.gameOptionId
    ? await pitchesService.getBookableGameOption(pitch.id, first.gameOptionId, tx)
    : undefined;
  const startAt = new Date(first.startAt);
  assertFromToday(startAt, now);
  // The contract asks for a Duration when there's no Game Option.
  const durationMinutes = option?.durationMinutes ?? first.durationMinutes!;
  return { option, startAt, durationMinutes, dates: datesUntil(startAt, durationMinutes, endDay, now) };
}

/** The dates Extend adds: after the end it has, and none before today. */
function planExtension(record: repo.WeeklyBookingRecord, endDay: string, now: Date): Time[] {
  if (record.stoppedAt || !record.customerName) {
    throw new HttpError(
      409,
      `This Weekly Booking ${record.stoppedAt ? "was stopped" : "ended long ago"}. Add a new one`,
      "STATE_CONFLICT",
    );
  }
  const next = addDays(endDayOf(record), 1);
  const today = dayOf(now);
  const from = next > today ? next : today;
  const day = addDays(from, (record.dayOfWeek - weekdayOf(from) + 7) % 7);
  return datesUntil(addMinutes(startOfDay(day), record.startMinute), record.durationMinutes, endDay, now);
}

/**
 * Runs `work` once per key, with the Pitch's lock held, so a repeated request waits and finds the
 * first one's result. `work` returns the Weekly Booking's id.
 */
async function once(
  { ownerId, pitchId, action, key, now }: { ownerId: string; pitchId: string; action: string; key: string; now: Date },
  input: object,
  work: (pitch: PitchDetail, tx: RepositoryContext) => Promise<string>,
): Promise<WeeklyBooking> {
  const scope = `weekly-bookings.${action}`;
  const requestHash = hashIdempotencyRequest(input);
  const { record, isNew } = await withTransaction(async (tx) => {
    const pitch = await pitchesService.lockPitch(pitchId, tx);
    assertOwner(pitch.ownerId === ownerId);
    const stored = await readIdempotentResult(ownerId, scope, key, tx);
    if (stored && stored.requestHash !== requestHash) {
      throw new HttpError(409, "Idempotency key was already used for a different request", "CONFLICT");
    }
    const id = stored?.resourceId ?? (await work(pitch, tx));
    if (!stored) {
      await storeIdempotentResult(
        {
          actorId: ownerId,
          scope,
          key,
          requestHash,
          resourceType: "WeeklyBooking",
          resourceId: id,
          responseStatus: action === "create" ? 201 : 200,
          // Not the customer: stored responses outlive the 12 months their details are kept.
          responseBody: { id },
          expiresAt: new Date(now.getTime() + DAY_MS),
        },
        tx,
      );
    }
    return { record: await requireOwned(ownerId, id, now, tx), isNew: !stored };
  });
  if (isNew) logTransition(ownerId, record, action);
  return toWeeklyBooking(record);
}

/** No customer details here: only ids may reach a log. */
function logTransition(actorId: string, record: repo.WeeklyBookingRecord, transition: string): void {
  logLifecycleTransition({
    actorId,
    pitchId: record.pitchId,
    transition: `weekly-booking.${transition}`,
    nextState: record.stoppedAt ? "STOPPED" : "RUNNING",
    metadata: { weeklyBookingId: record.id },
  });
}

export async function checkWeeklyBooking(
  ownerId: string,
  input: CheckWeeklyBookingPayload,
  now: Date = new Date(),
): Promise<WeeklyBookingCheck> {
  const pitch = await pitchesService.getPitch(input.first.pitchId);
  assertOwner(pitch.ownerId === ownerId);
  return checkDates(pitch, (await planNew(pitch, input, now)).dates);
}

export function createWeeklyBooking(
  ownerId: string,
  input: CreateWeeklyBookingPayload,
  key: string,
  now: Date = new Date(),
): Promise<WeeklyBooking> {
  const { first, endDay, leaveOut } = input;
  return once({ ownerId, pitchId: first.pitchId, action: "create", key, now }, input, async (pitch, tx) => {
    const { option, startAt, durationMinutes, dates } = await planNew(pitch, input, now, tx);
    const agreed = agreedDates(await checkDates(pitch, dates, tx), {
      leaveOut,
      acceptWarnings: first.acceptWarnings,
    });
    const terms = {
      pitchId: pitch.id,
      gameOptionId: option?.id,
      format: option?.format ?? first.format,
      priceAmountMinor: first.priceAmountMinor ?? option!.price.amountMinor,
      customerName: first.customerName,
      customerPhone: first.customerPhone,
      note: first.note || null,
    };
    const day = dayOf(startAt);
    const id = await repo.createWeeklyBooking(
      {
        ...terms,
        dayOfWeek: weekdayOf(day),
        startMinute: minutesBetween(startOfDay(day), startAt),
        durationMinutes,
        endDay: new Date(endDay),
      },
      tx,
    );
    await createDirectBookings(
      agreed.map((date) => ({ ...terms, weeklyBookingId: id, startAt: date.startAt, endAt: date.endAt })),
      tx,
    );
    return id;
  });
}

export async function getWeeklyBooking(
  ownerId: string,
  id: string,
  now: Date = new Date(),
): Promise<WeeklyBooking> {
  return toWeeklyBooking(await requireOwned(ownerId, id, now));
}

/** For Today: those with three dates or fewer left. One with none left has ended. */
export async function getEndingWeeklyBookings(
  ownerId: string,
  now: Date = new Date(),
): Promise<EndingWeeklyBookings> {
  const pitchIds = await pitchesService.getOwnedPitchIds(ownerId);
  const running = (await repo.findRunningWeeklyBookings(pitchIds, now)).map(toWeeklyBooking);
  return { items: running.filter((weekly) => weekly.datesLeft <= WEEKLY_BOOKING_ENDING_DATES) };
}

export async function checkExtendWeeklyBooking(
  ownerId: string,
  id: string,
  { endDay }: CheckExtendWeeklyBookingInput,
  now: Date = new Date(),
): Promise<WeeklyBookingCheck> {
  const record = await requireOwned(ownerId, id, now);
  return checkDates(await pitchesService.getPitch(record.pitchId), planExtension(record, endDay, now));
}

export async function extendWeeklyBooking(
  ownerId: string,
  id: string,
  input: ExtendWeeklyBookingPayload,
  key: string,
  now: Date = new Date(),
): Promise<WeeklyBooking> {
  const { pitchId } = await requireOwned(ownerId, id, now);
  return once({ ownerId, pitchId, action: "extend", key, now }, { id, ...input }, async (pitch, tx) => {
    const record = await requireOwned(ownerId, id, now, tx);
    const agreed = agreedDates(await checkDates(pitch, planExtension(record, input.endDay, now), tx), input);
    const { gameOptionId, format, priceAmountMinor, customerName, customerPhone, note } = record;
    await createDirectBookings(
      agreed.map(({ startAt, endAt }) => ({
        weeklyBookingId: id,
        pitchId,
        startAt,
        endAt,
        gameOptionId,
        format,
        priceAmountMinor,
        customerName,
        customerPhone,
        note,
      })),
      tx,
    );
    await repo.updateWeeklyBooking(id, { endDay: new Date(input.endDay) }, tx);
    return id;
  });
}

/** Changes one date and the following ones, except those that are paid, cancelled or didn't come. */
export async function updateWeeklyBooking(
  ownerId: string,
  id: string,
  { fromDirectBookingId, note, ...changes }: UpdateWeeklyBookingInput,
  now: Date = new Date(),
): Promise<WeeklyBooking> {
  const { pitchId } = await requireOwned(ownerId, id, now);
  const record = await withTransaction(async (tx) => {
    // Extend and a move of one of the dates take the same lock, so every following date is seen.
    await pitchesService.lockPitch(pitchId, tx);
    const from = await findDirectBookingById(fromDirectBookingId, tx);
    if (from?.weeklyBookingId !== id) {
      throw new HttpError(404, "This Weekly Booking has no such date", "NOT_FOUND");
    }
    assertCustomerKept(from.endAt, { ...changes, note }, now);
    const data = { ...changes, note: note === "" ? null : note };
    await updateUnpaidWeeklyDates(id, { gte: from.startAt }, data, tx);
    await repo.updateWeeklyBooking(id, data, tx);
    return requireOwned(ownerId, id, now, tx);
  });
  logTransition(ownerId, record, "change");
  return toWeeklyBooking(record);
}

/** Cancels the coming dates that aren't paid. Stopping it again changes nothing. */
export async function stopWeeklyBooking(
  ownerId: string,
  id: string,
  key: string,
  now: Date = new Date(),
): Promise<WeeklyBooking> {
  const { pitchId } = await requireOwned(ownerId, id, now);
  return once({ ownerId, pitchId, action: "stop", key, now }, { id }, async (_pitch, tx) => {
    const { stoppedAt } = await requireOwned(ownerId, id, now, tx);
    if (!stoppedAt) {
      await updateUnpaidWeeklyDates(id, { gt: now }, { status: "CANCELLED" }, tx);
      await repo.updateWeeklyBooking(id, { stoppedAt: now }, tx);
    }
    return id;
  });
}
