import {
  AvailableSlot,
  AvailableSlotQuery,
  CreatePitchBlockInput,
  CreatePitchBlockResponse,
  CreatePitchInput,
  DirectBookingClash,
  GameOption,
  minutesToTimeString,
  Money,
  Pitch,
  PitchAvailabilityRule,
  PitchBlock,
  PitchDetail,
  PitchQuery,
  SetPitchAvailabilityRuleItem,
  timeStringToMinutes,
  UpdatePitchInput,
} from "@footconnect/shared";
import { isUniqueViolation } from "../../lib/prisma";
import { withTransaction, type RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import {
  getBlockingBookingRangesForPitch,
  getBlockingBookingsForPitch,
  getBlockingDirectBookingsForPitch,
  findBookedTournamentMatch,
} from "../bookings/bookings.service";
import { findHeldTimes } from "../tournaments/tournaments.service";
import { findGameOptionById, toGameOption } from "./game-options/game-options.service";
import { computeAvailableSlots, getOpenRanges } from "./inventory";
import * as repo from "./pitches.repository";
import type { PitchWithRulesAndBlocks } from "./pitches.repository";

function toAvailabilityRule(r: {
  id: string;
  pitchId: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  timezone: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): PitchAvailabilityRule {
  return {
    id: r.id,
    pitchId: r.pitchId,
    dayOfWeek: r.dayOfWeek,
    startMinute: r.startMinute,
    endMinute: r.endMinute,
    startTime: minutesToTimeString(r.startMinute),
    endTime: minutesToTimeString(r.endMinute),
    timezone: "Africa/Algiers",
    isActive: r.isActive,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function toPitchBlock(b: {
  id: string;
  pitchId: string;
  startAt: Date;
  endAt: Date;
  reason: string | null;
  createdById: string;
  createdAt: Date;
  cancelledAt: Date | null;
}): PitchBlock {
  return {
    id: b.id,
    pitchId: b.pitchId,
    startAt: b.startAt.toISOString(),
    endAt: b.endAt.toISOString(),
    reason: b.reason,
    createdById: b.createdById,
    createdAt: b.createdAt.toISOString(),
    cancelledAt: b.cancelledAt ? b.cancelledAt.toISOString() : null,
  };
}

function toPitch(p: PitchWithRulesAndBlocks): Pitch {
  const activeOptions = (p.gameOptions ?? []).filter((o) => o.isActive);
  const supportedFormats = Array.from(new Set(activeOptions.map((o) => o.format as any)));
  let fromPrice: Money | undefined;
  if (activeOptions.length > 0) {
    const lowest = activeOptions.reduce((min, o) =>
      o.priceAmountMinor < min.priceAmountMinor ? o : min,
    );
    fromPrice = {
      amountMinor: lowest.priceAmountMinor,
      currency: lowest.currency as "DZD",
    };
  }

  return {
    id: p.id,
    ownerId: p.ownerId,
    name: p.name,
    description: p.description,
    address: p.address,
    city: p.city,
    lat: p.lat,
    lng: p.lng,
    surface: p.surface,
    amenities: p.amenities,
    photos: p.photos,
    bufferMinutes: p.bufferMinutes ?? 0,
    leadTimeMinutes: p.leadTimeMinutes ?? 120,
    isActive: p.isActive,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    supportedFormats,
    fromPrice,
  };
}

function toPitchDetail(p: PitchWithRulesAndBlocks): PitchDetail {
  const rules = p.availabilityRules.map(toAvailabilityRule);
  const blocks = p.blocks.map(toPitchBlock);
  const activeOptions = (p.gameOptions ?? []).filter((o) => o.isActive);
  return {
    ...toPitch(p),
    availabilityRules: rules,
    blocks,
    gameOptions: activeOptions.map(toGameOption),
  };
}

export function validateAvailabilityRules(rules: SetPitchAvailabilityRuleItem[]): void {
  for (const rule of rules) {
    if (rule.dayOfWeek < 0 || rule.dayOfWeek > 6) {
      throw new HttpError(400, "dayOfWeek must be between 0 and 6");
    }
    if (rule.startMinute < 0 || rule.startMinute > 1440) {
      throw new HttpError(400, "startMinute must be between 0 and 1440");
    }
    if (rule.endMinute < 0 || rule.endMinute > 1440) {
      throw new HttpError(400, "endMinute must be between 0 and 1440");
    }
    if (rule.startMinute % 30 !== 0 || rule.endMinute % 30 !== 0) {
      throw new HttpError(400, "Operating Hours must start and end on the half-hour");
    }
    if (rule.endMinute <= rule.startMinute) {
      throw new HttpError(400, "endMinute must be greater than startMinute");
    }
    if (rule.endMinute - rule.startMinute < 30) {
      throw new HttpError(400, "Availability rules must be at least 30 minutes long");
    }
  }

  const activeRulesByDay = new Map<number, SetPitchAvailabilityRuleItem[]>();
  for (const rule of rules) {
    if (!rule.isActive) continue;
    const dayRules = activeRulesByDay.get(rule.dayOfWeek) ?? [];
    dayRules.push(rule);
    activeRulesByDay.set(rule.dayOfWeek, dayRules);
  }

  for (const [day, dayRules] of activeRulesByDay.entries()) {
    dayRules.sort((a, b) => a.startMinute - b.startMinute);
    for (let i = 0; i < dayRules.length - 1; i++) {
      const current = dayRules[i];
      const next = dayRules[i + 1];
      if (current !== undefined && next !== undefined && current.endMinute > next.startMinute) {
        throw new HttpError(
          400,
          `Overlapping active availability rules on day ${day}: (${minutesToTimeString(current.startMinute)}-${minutesToTimeString(current.endMinute)}) overlaps with (${minutesToTimeString(next.startMinute)}-${minutesToTimeString(next.endMinute)})`,
        );
      }
    }
  }
}

export async function createPitch(userId: string, input: CreatePitchInput): Promise<PitchDetail> {
  try {
    return toPitchDetail(await repo.createPitch(userId, input));
  } catch (error) {
    // Two initial Game Options with the same Format and Duration trip the partial unique index.
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "An active Game Option already exists for this Format and Duration");
    }
    throw error;
  }
}

export async function getPitch(id: string, tx?: RepositoryContext): Promise<PitchDetail> {
  const pitch = await repo.findPitchById(id, tx);
  if (!pitch) throw new HttpError(404, "Pitch not found");
  return toPitchDetail(pitch);
}

/** The Pitch, with its calendar held for this transaction. Whoever adds to it takes this first. */
export async function lockPitch(id: string, tx: RepositoryContext): Promise<PitchDetail> {
  const pitch = await repo.lockPitchById(id, tx);
  if (!pitch) throw new HttpError(404, "Pitch not found");
  return toPitchDetail(pitch);
}

/** Several Pitches at once, always in the order of their ids, so two callers never wait for each other. */
export async function lockPitches(ids: string[], tx: RepositoryContext): Promise<PitchDetail[]> {
  const pitches: PitchDetail[] = [];
  for (const id of [...ids].sort()) pitches.push(await lockPitch(id, tx));
  return pitches;
}

export function isWithinOperatingHours(pitch: PitchDetail, startAt: Date, endAt: Date): boolean {
  return getOpenRanges(pitch.availabilityRules, startAt, endAt).some(
    (open) => open.startAt <= startAt && open.endAt >= endAt,
  );
}

/** Ownership lookups for other modules (spec #12: bookings reads Pitch ownership only through here). */
export async function isPitchOwner(
  pitchId: string,
  userId: string,
  tx?: RepositoryContext,
): Promise<boolean> {
  return (await repo.findPitchOwnerId(pitchId, tx)) === userId;
}

export function getOwnedPitchIds(ownerId: string, tx?: RepositoryContext): Promise<string[]> {
  return repo.findPitchIdsByOwner(ownerId, tx);
}

export async function hasConflictingPitchBlock(
  pitchId: string,
  startAt: Date,
  endAt: Date,
  tx?: RepositoryContext,
): Promise<boolean> {
  const blocks = await repo.findActivePitchBlocks(pitchId, startAt, endAt, tx);
  return blocks.length > 0;
}

export async function findActivePitchBlocks(
  pitchId: string,
  from: Date,
  to: Date,
  tx?: RepositoryContext,
): Promise<PitchBlock[]> {
  const blocks = await repo.findActivePitchBlocks(pitchId, from, to, tx);
  return blocks.map(toPitchBlock);
}

export async function getMyPitches(userId: string): Promise<Pitch[]> {
  const pitches = await repo.findMyPitches(userId);
  return pitches.map(toPitch);
}

/** The owner's Pitches with their Operating Hours and Closures, also those switched off. */
export async function getMyPitchDetails(userId: string): Promise<PitchDetail[]> {
  const pitches = await repo.findMyPitches(userId);
  return pitches.map(toPitchDetail);
}

export async function searchPitches(query: PitchQuery): Promise<Pitch[]> {
  const pitches = await repo.findPitches(query);
  return pitches.map(toPitch);
}

export async function updatePitch(
  userId: string,
  pitchId: string,
  input: UpdatePitchInput,
): Promise<PitchDetail> {
  const pitch = await repo.findPitchById(pitchId);
  if (!pitch) throw new HttpError(404, "Pitch not found");
  if (pitch.ownerId !== userId) {
    throw new HttpError(403, "Only the pitch owner can update this pitch");
  }

  const updated = await repo.updatePitch(pitchId, input);
  return toPitchDetail(updated);
}

export async function getAvailabilityRules(pitchId: string): Promise<PitchAvailabilityRule[]> {
  const pitch = await repo.findPitchById(pitchId);
  if (!pitch) throw new HttpError(404, "Pitch not found");
  const rules = await repo.findAvailabilityRules(pitchId);
  return rules.map(toAvailabilityRule);
}

export async function setAvailabilityRules(
  userId: string,
  pitchId: string,
  rulesInput: SetPitchAvailabilityRuleItem[],
): Promise<PitchAvailabilityRule[]> {
  const pitch = await repo.findPitchById(pitchId);
  if (!pitch) throw new HttpError(404, "Pitch not found");
  if (pitch.ownerId !== userId) {
    throw new HttpError(403, "Only the pitch owner can set availability rules");
  }

  validateAvailabilityRules(rulesInput);

  const updated = await repo.replaceAvailabilityRules(pitchId, rulesInput);
  return updated.map(toAvailabilityRule);
}

export async function createPitchBlock(
  userId: string,
  pitchId: string,
  input: CreatePitchBlockInput,
): Promise<CreatePitchBlockResponse> {
  const startAt = new Date(input.startAt);
  const endAt = new Date(input.endAt);
  if (isNaN(startAt.getTime()) || isNaN(endAt.getTime()) || endAt.getTime() <= startAt.getTime()) {
    throw new HttpError(400, "endAt must be after startAt");
  }

  return withTransaction(async (tx) => {
    const pitch = await lockPitch(pitchId, tx);
    if (pitch.ownerId !== userId) {
      throw new HttpError(403, "Only the pitch owner can block this pitch");
    }
    // One whose Teams are known has a Booking, and before that it holds the time itself.
    const [held] = await findHeldTimes({ pitchIds: [pitchId], from: startAt, to: endAt }, tx);
    const toCome = { pitchId, from: new Date(Math.max(startAt.getTime(), Date.now())), to: endAt };
    const match = held ?? (await findBookedTournamentMatch(toCome, tx));
    if (match) {
      const details: DirectBookingClash = {
        kind: "TOURNAMENT_MATCH",
        id: match.id,
        startAt: match.startAt.toISOString(),
        endAt: match.endAt.toISOString(),
      };
      throw new HttpError(
        409,
        "A tournament match has some of this time. Move the match first, or cancel the tournament",
        "INVENTORY_CONFLICT",
        details,
      );
    }
    const block = await repo.createPitchBlock(
      pitchId,
      { startAt, endAt, reason: input.reason ?? null, createdById: userId },
      tx,
    );
    return {
      ...toPitchBlock(block),
      overlappingBookings: await getBlockingBookingsForPitch(pitchId, startAt, endAt, tx),
      overlappingDirectBookings: await getBlockingDirectBookingsForPitch(pitchId, startAt, endAt, tx),
    };
  });
}

export async function cancelPitchBlock(
  userId: string,
  pitchId: string,
  blockId: string,
): Promise<void> {
  const pitch = await repo.findPitchById(pitchId);
  if (!pitch) throw new HttpError(404, "Pitch not found");
  if (pitch.ownerId !== userId) {
    throw new HttpError(403, "Only the pitch owner can manage blocks for this pitch");
  }

  const block = await repo.findPitchBlockById(blockId);
  if (!block || block.pitchId !== pitchId || block.cancelledAt !== null) {
    throw new HttpError(404, "Pitch block not found");
  }

  await repo.cancelPitchBlock(blockId);
}

/** The only place Slot inputs are gathered, so the Slot list and booking agree on which Slots exist. */
async function slotsFor(
  pitch: { id: string; bufferMinutes?: number | null; leadTimeMinutes?: number | null },
  option: GameOption,
  window: { from: Date; to: Date },
  now: Date,
  tx?: RepositoryContext,
): Promise<AvailableSlot[]> {
  const bufferMinutes = pitch.bufferMinutes ?? 0;
  // A Booking ending just before `from` still blocks the next Slot through its Buffer.
  const lookbackFrom = new Date(window.from.getTime() - bufferMinutes * 60 * 1000);
  const [rules, blocks, blockingBookings] = await Promise.all([
    repo.findAvailabilityRules(pitch.id, tx),
    repo.findActivePitchBlocks(pitch.id, window.from, window.to, tx),
    getBlockingBookingRangesForPitch(pitch.id, lookbackFrom, window.to, tx),
  ]);
  return computeAvailableSlots({
    fixedPrice: option.price,
    rules: rules.map(toAvailabilityRule),
    blocks: blocks.map(toPitchBlock),
    from: window.from,
    to: window.to,
    durationMinutes: option.durationMinutes,
    blockingBookings,
    bufferMinutes,
    leadTimeMinutes: pitch.leadTimeMinutes ?? 120,
    now,
  });
}

export async function getAvailableSlots(
  pitchId: string,
  query: AvailableSlotQuery,
  now: Date,
): Promise<AvailableSlot[]> {
  const pitch = await repo.findPitchById(pitchId);
  if (!pitch) throw new HttpError(404, "Pitch not found");

  const option = await findGameOptionById(pitchId, query.gameOptionId);
  if (!option || !option.isActive) {
    throw new HttpError(404, "Game Option not found");
  }

  return slotsFor(pitch, option, { from: new Date(query.from), to: new Date(query.to) }, now);
}

/** Loads the Game Option a Booking is made against. Foreign options are 404, inactive ones 422. */
export async function getBookableGameOption(
  pitchId: string,
  gameOptionId: string,
  tx?: RepositoryContext,
): Promise<GameOption> {
  const option = await findGameOptionById(pitchId, gameOptionId, tx);
  if (!option) throw new HttpError(404, "Game Option not found for this Pitch", "NOT_FOUND");
  if (!option.isActive) {
    throw new HttpError(422, "Game Option is no longer active", "CONDITIONS_VIOLATION");
  }
  return option;
}

/** The Slot for `option` starting exactly at `startAt` right now, or none when it is off-grid, too soon, closed or taken. */
export async function findBookableSlot(
  pitch: PitchDetail,
  option: GameOption,
  startAt: Date,
  now: Date,
  tx?: RepositoryContext,
): Promise<AvailableSlot | undefined> {
  const endAt = new Date(startAt.getTime() + option.durationMinutes * 60 * 1000);
  const slots = await slotsFor(pitch, option, { from: startAt, to: endAt }, now, tx);
  return slots.find((s) => new Date(s.startAt).getTime() === startAt.getTime());
}

export { getOpenRanges, startOfAlgiersDay } from "./inventory";
export * from "./game-options/game-options.service";
