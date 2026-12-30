import type {
  CreateDirectBookingPayload,
  DirectBooking,
  DirectBookingClash,
  DirectBookingWarnings,
  ListDirectBookingsQuery,
  PaginatedDirectBookings,
  PitchDetail,
  UpdateDirectBookingPayload,
  UpdateDirectBookingPaymentInput,
} from "@footconnect/shared";
import type { DirectBooking as DirectBookingRecord } from "@prisma/client";
import {
  hashIdempotencyRequest,
  readIdempotentResult,
  storeIdempotentResult,
} from "../../../lib/idempotency";
import { logger } from "../../../lib/logger";
import { logLifecycleTransition } from "../../../lib/observability";
import { withTransaction, type RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as pitchesService from "../../pitches/pitches.service";
import { eraseWeeklyCustomerDetails } from "../weekly-bookings/weekly-bookings.repository";
import {
  addMinutes,
  assertCustomerKept,
  assertFromToday,
  assertOwner,
  customerCutoff,
  findObstacles,
  minutesBetween,
  readCalendar,
} from "./direct-booking-rules";
import * as repo from "./direct-bookings.repository";

const DAY_MS = 24 * 60 * 60 * 1000;
const CREATE_SCOPE = "direct-bookings.create";

export function toDirectBooking(record: DirectBookingRecord): DirectBooking {
  return {
    id: record.id,
    pitchId: record.pitchId,
    weeklyBookingId: record.weeklyBookingId,
    startAt: record.startAt.toISOString(),
    endAt: record.endAt.toISOString(),
    durationMinutes: minutesBetween(record.startAt, record.endAt),
    gameOptionId: record.gameOptionId,
    format: record.format,
    priceAmountMinor: record.priceAmountMinor,
    currency: record.currency as "DZD",
    customerName: record.customerName,
    customerPhone: record.customerPhone,
    note: record.note,
    status: record.status,
    paymentStatus: record.paymentStatus,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

const notFound = () => new HttpError(404, "Direct Booking not found", "NOT_FOUND");
const wrongState = (verb: string, { status }: DirectBookingRecord) =>
  new HttpError(409, `Cannot ${verb} a Direct Booking with status ${status}`, "STATE_CONFLICT");

async function requireOwned(ownerId: string, id: string): Promise<DirectBookingRecord> {
  const record = await repo.findDirectBookingById(id);
  if (!record) throw notFound();
  assertOwner(await pitchesService.isPitchOwner(record.pitchId, ownerId));
  return record;
}

/** No customer details here: only ids may reach a log. */
function logTransition(actorId: string, record: DirectBookingRecord, transition: string): void {
  logLifecycleTransition({
    actorId,
    pitchId: record.pitchId,
    transition: `direct-booking.${transition}`,
    nextState: record.status,
    metadata: { directBookingId: record.id },
  });
}

/**
 * Refuses a time that something else has, and one the owner should know about until they accept it.
 * The caller holds the Pitch's lock, so nothing can take the time in between (ADR 0011).
 */
async function assertFree(
  pitch: PitchDetail,
  startAt: Date,
  endAt: Date,
  { acceptWarnings, exceptId }: { acceptWarnings: boolean; exceptId?: string },
  tx: RepositoryContext,
): Promise<void> {
  const calendar = await readCalendar(pitch, startAt, endAt, { exceptId, tx });
  const { clashes, warnings } = findObstacles(pitch, calendar, startAt, endAt);
  const [clash] = clashes;
  if (clash) {
    const what = {
      BOOKING: "A Booking",
      DIRECT_BOOKING: "A Direct Booking",
      CLOSURE: "A Closure",
      TOURNAMENT_MATCH: "A tournament match",
    }[clash.kind];
    const details: DirectBookingClash = clash;
    throw new HttpError(409, `${what} already has this time`, "INVENTORY_CONFLICT", details);
  }
  if (warnings.length > 0 && !acceptWarnings) {
    const details: DirectBookingWarnings = { warnings };
    throw new HttpError(
      422,
      "This time is outside Operating Hours or inside a Buffer",
      "CONDITIONS_VIOLATION",
      details,
    );
  }
}

export async function createDirectBooking(
  ownerId: string,
  input: CreateDirectBookingPayload,
  idempotencyKey: string,
  now: Date = new Date(),
): Promise<DirectBooking> {
  const requestHash = hashIdempotencyRequest(input);
  const { record, isNew } = await withTransaction(async (tx) => {
    const pitch = await pitchesService.lockPitch(input.pitchId, tx);
    assertOwner(pitch.ownerId === ownerId);

    const stored = await readIdempotentResult(ownerId, CREATE_SCOPE, idempotencyKey, tx);
    if (stored) {
      if (stored.requestHash !== requestHash) {
        throw new HttpError(409, "Idempotency key was already used for a different request", "CONFLICT");
      }
      const earlier = await repo.findDirectBookingById(stored.resourceId, tx);
      if (!earlier) throw notFound();
      return { record: earlier, isNew: false };
    }

    const option = input.gameOptionId
      ? await pitchesService.getBookableGameOption(pitch.id, input.gameOptionId, tx)
      : undefined;
    const startAt = new Date(input.startAt);
    // The contract asks for a Duration and a Price when there's no Game Option.
    const endAt = addMinutes(startAt, option?.durationMinutes ?? input.durationMinutes!);
    assertFromToday(startAt, now);
    await assertFree(pitch, startAt, endAt, input, tx);

    const created = await repo.createDirectBooking(
      {
        pitchId: pitch.id,
        startAt,
        endAt,
        gameOptionId: option?.id,
        format: option?.format ?? input.format,
        priceAmountMinor: input.priceAmountMinor ?? option!.price.amountMinor,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        note: input.note || null,
      },
      tx,
    );
    await storeIdempotentResult(
      {
        actorId: ownerId,
        scope: CREATE_SCOPE,
        key: idempotencyKey,
        requestHash,
        resourceType: "DirectBooking",
        resourceId: created.id,
        responseStatus: 201,
        // Not the customer: stored responses outlive the 12 months their details are kept.
        responseBody: { id: created.id },
        expiresAt: new Date(now.getTime() + DAY_MS),
      },
      tx,
    );
    return { record: created, isNew: true };
  });
  if (isNew) logTransition(ownerId, record, "add");
  return toDirectBooking(record);
}

export async function getDirectBooking(ownerId: string, id: string): Promise<DirectBooking> {
  return toDirectBooking(await requireOwned(ownerId, id));
}

export async function listDirectBookings(
  ownerId: string,
  query: ListDirectBookingsQuery,
): Promise<PaginatedDirectBookings> {
  const ownedPitchIds = await pitchesService.getOwnedPitchIds(ownerId);
  const { items, total } = await repo.findDirectBookings(ownedPitchIds, query);
  return { items: items.map(toDirectBooking), total, page: query.page, pageSize: query.pageSize };
}

export async function updateDirectBooking(
  ownerId: string,
  id: string,
  input: UpdateDirectBookingPayload,
  now: Date = new Date(),
): Promise<DirectBooking> {
  const { pitchId } = await requireOwned(ownerId, id);
  const record = await withTransaction(async (tx) => {
    const pitch = await pitchesService.lockPitch(pitchId, tx);
    const current = await repo.findDirectBookingById(id, tx);
    if (!current) throw notFound();
    if (current.status !== "BOOKED") throw wrongState("change", current);

    // The same Game Option again copies nothing: the Price may have been changed since.
    const option =
      input.gameOptionId && input.gameOptionId !== current.gameOptionId
        ? await pitchesService.getBookableGameOption(pitchId, input.gameOptionId, tx)
        : undefined;
    const currentMinutes = minutesBetween(current.startAt, current.endAt);
    const minutes = option?.durationMinutes ?? input.durationMinutes ?? currentMinutes;
    const format = option?.format ?? (input.format === undefined ? current.format : input.format);
    const isTyped = minutes !== currentMinutes || format !== current.format;
    const startAt = input.startAt ? new Date(input.startAt) : current.startAt;
    const endAt = addMinutes(startAt, minutes);

    const isMoved = startAt.getTime() !== current.startAt.getTime();
    if (isMoved) assertFromToday(startAt, now);
    if (isMoved || minutes !== currentMinutes) {
      await assertFree(pitch, startAt, endAt, { ...input, exceptId: id }, tx);
    }

    assertCustomerKept(endAt, input, now);

    const updated = await repo.updateDirectBookingIf(
      id,
      { status: "BOOKED" },
      {
        startAt,
        endAt,
        format,
        gameOptionId: option?.id ?? (isTyped ? null : current.gameOptionId),
        priceAmountMinor: input.priceAmountMinor ?? option?.price.amountMinor,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        note: input.note === "" ? null : input.note,
      },
      tx,
    );
    // Cancelling doesn't wait for the Pitch's lock, so it can come in between.
    if (!updated) throw wrongState("change", (await repo.findDirectBookingById(id, tx)) ?? current);
    return updated;
  });
  logTransition(ownerId, record, "change");
  return toDirectBooking(record);
}

/**
 * Leaves BOOKED, which frees the time at once. Repeating it changes nothing.
 * With `startedBy`, only one that started by then: an edit may be moving it at this moment.
 */
async function release(
  ownerId: string,
  id: string,
  status: "CANCELLED" | "DID_NOT_COME",
  startedBy?: Date,
): Promise<DirectBooking> {
  const updated = await repo.updateDirectBookingIf(
    id,
    { status: "BOOKED", startAt: { lte: startedBy } },
    { status },
  );
  if (!updated) {
    const current = await repo.findDirectBookingById(id);
    if (!current) throw notFound();
    if (current.status === "BOOKED") {
      throw new HttpError(409, "This Direct Booking hasn't started. Cancel it instead", "STATE_CONFLICT");
    }
    if (current.status !== status) {
      throw wrongState(status === "CANCELLED" ? "cancel" : "mark as didn't come", current);
    }
    return toDirectBooking(current);
  }
  logTransition(ownerId, updated, status === "CANCELLED" ? "cancel" : "did-not-come");
  return toDirectBooking(updated);
}

export async function cancelDirectBooking(ownerId: string, id: string): Promise<DirectBooking> {
  await requireOwned(ownerId, id);
  return release(ownerId, id, "CANCELLED");
}

export async function markDirectBookingDidNotCome(
  ownerId: string,
  id: string,
  now: Date = new Date(),
): Promise<DirectBooking> {
  await requireOwned(ownerId, id);
  return release(ownerId, id, "DID_NOT_COME", now);
}

export async function updateDirectBookingPayment(
  ownerId: string,
  id: string,
  { paymentStatus }: UpdateDirectBookingPaymentInput,
): Promise<DirectBooking> {
  const current = await requireOwned(ownerId, id);
  const updated = await repo.updateDirectBookingIf(id, { status: { not: "CANCELLED" } }, { paymentStatus });
  if (!updated) throw wrongState("mark the payment of", { ...current, status: "CANCELLED" });
  return toDirectBooking(updated);
}

/** Those a new Closure covers. */
export async function getBlockingDirectBookingsForPitch(
  pitchId: string,
  from: Date,
  to: Date,
  tx?: RepositoryContext,
): Promise<DirectBooking[]> {
  const records = await repo.findBlockingDirectBookings({ pitchIds: [pitchId], from, to }, tx);
  return records.map(toDirectBooking);
}

/** The worker runs this once a day. The time, the Price and the payment stay. */
export async function eraseOldCustomerDetails(now: Date = new Date()): Promise<void> {
  const cutoff = customerCutoff(now);
  const count =
    (await repo.eraseCustomerDetails(cutoff)) + (await eraseWeeklyCustomerDetails(cutoff));
  if (count > 0) logger.info({ count }, "Erased old customer details");
}
