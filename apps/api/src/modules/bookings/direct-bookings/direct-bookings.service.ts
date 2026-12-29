import {
  DIRECT_BOOKING_CUSTOMER_KEPT_MONTHS,
  type CreateDirectBookingPayload,
  type DirectBooking,
  type DirectBookingClash,
  type DirectBookingWarning,
  type ListDirectBookingsQuery,
  type PaginatedDirectBookings,
  type PitchDetail,
  type UpdateDirectBookingPayload,
  type UpdateDirectBookingPaymentInput,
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
import { findBlockingBookings } from "../bookings.repository";
import * as repo from "./direct-bookings.repository";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const CREATE_SCOPE = "direct-bookings.create";

const minutesBetween = (startAt: Date, endAt: Date) =>
  (endAt.getTime() - startAt.getTime()) / MINUTE_MS;
const addMinutes = (date: Date, minutes: number) => new Date(date.getTime() + minutes * MINUTE_MS);

export function toDirectBooking(record: DirectBookingRecord): DirectBooking {
  return {
    id: record.id,
    pitchId: record.pitchId,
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

function assertOwner(isOwner: boolean): void {
  if (!isOwner) {
    throw new HttpError(403, "Only the Pitch Owner can manage its Direct Bookings", "FORBIDDEN");
  }
}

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

function assertFromToday(startAt: Date, now: Date): void {
  if (startAt < pitchesService.startOfAlgiersDay(now)) {
    throw new HttpError(422, "A Direct Booking can't start before today", "CONDITIONS_VIOLATION");
  }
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
  const bufferStart = addMinutes(startAt, -pitch.bufferMinutes);
  const near = { from: bufferStart, to: endAt };
  const [bookings, directBookings, closures] = await Promise.all([
    findBlockingBookings({ pitchId: pitch.id, ...near }, tx),
    repo.findBlockingDirectBookings({ pitchIds: [pitch.id], ...near, exceptId }, tx),
    pitchesService.findActivePitchBlocks(pitch.id, startAt, endAt, tx),
  ]);
  const taken = [
    ...bookings.map((b) => ({ ...b, kind: "BOOKING" as const })),
    ...directBookings.map((b) => ({ ...b, kind: "DIRECT_BOOKING" as const })),
    ...closures.map((c) => ({
      id: c.id,
      kind: "CLOSURE" as const,
      startAt: new Date(c.startAt),
      endAt: new Date(c.endAt),
    })),
  ];

  const clash = taken.find((t) => t.endAt > startAt);
  if (clash) {
    const details: DirectBookingClash = {
      kind: clash.kind,
      id: clash.id,
      startAt: clash.startAt.toISOString(),
      endAt: clash.endAt.toISOString(),
    };
    const what = { BOOKING: "A Booking", DIRECT_BOOKING: "A Direct Booking", CLOSURE: "A Closure" }[clash.kind];
    throw new HttpError(409, `${what} already has this time`, "INVENTORY_CONFLICT", details);
  }

  if (acceptWarnings) return;
  const warnings: DirectBookingWarning[] = [];
  if (!pitchesService.isWithinOperatingHours(pitch, startAt, endAt)) warnings.push("OUTSIDE_OPERATING_HOURS");
  if (taken.length > 0) warnings.push("INSIDE_BUFFER"); // What's left ends in the Buffer before it.
  if (warnings.length > 0) {
    throw new HttpError(
      422,
      "This time is outside Operating Hours or inside a Buffer",
      "CONDITIONS_VIOLATION",
      { warnings },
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

    if (endAt <= customerCutoff(now) && (input.customerName || input.customerPhone || input.note)) {
      throw new HttpError(
        422,
        `A customer's details are kept for ${DIRECT_BOOKING_CUSTOMER_KEPT_MONTHS} months`,
        "CONDITIONS_VIOLATION",
      );
    }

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

/** Direct Bookings that ended by then no longer keep their customer's details. */
function customerCutoff(now: Date): Date {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - DIRECT_BOOKING_CUSTOMER_KEPT_MONTHS);
  return cutoff;
}

/** The worker runs this once a day. The time, the Price and the payment stay. */
export async function eraseOldCustomerDetails(now: Date = new Date()): Promise<void> {
  const count = await repo.eraseCustomerDetails(customerCutoff(now));
  if (count > 0) logger.info({ count }, "Erased old customer details");
}
