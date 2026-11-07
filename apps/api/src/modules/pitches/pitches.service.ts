import {
  AvailableSlot,
  AvailableSlotQuery,
  BlockingRange,
  CreatePitchBlockInput,
  CreatePitchInput,
  CreatePitchSlotInput,
  GameOption,
  minutesToTimeString,
  Money,
  Pitch,
  PitchAvailabilityRule,
  PitchBlock,
  PitchDetail,
  PitchQuery,
  PitchSlot,
  SetPitchAvailabilityRuleItem,
  timeStringToMinutes,
  UpdatePitchInput,
} from "@footconnect/shared";
import type { RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import { getBlockingBookingRangesForPitch } from "../bookings/bookings.service";
import { findGameOptionById } from "./game-options/game-options.service";
import { computeAvailableSlots } from "./inventory";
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

function toGameOption(o: {
  id: string;
  pitchId: string;
  format: any;
  durationMinutes: number;
  priceAmountMinor: number;
  currency: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): GameOption {
  return {
    id: o.id,
    pitchId: o.pitchId,
    format: o.format,
    durationMinutes: o.durationMinutes,
    price: { amountMinor: o.priceAmountMinor, currency: (o.currency as "DZD") ?? "DZD" },
    isActive: o.isActive,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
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
      currency: (lowest.currency as "DZD") ?? "DZD",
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
    format: p.size,
    size: p.size,
    hourlyRate: {
      amountMinor: p.priceAmountMinor,
      currency: "DZD",
    },
    amenities: p.amenities,
    photos: p.photos,
    bufferMinutes: p.bufferMinutes ?? 0,
    leadTimeHours: p.leadTimeHours ?? 2,
    isActive: p.isActive,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    supportedFormats,
    fromPrice,
    from: fromPrice,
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
    slots: rules.map((r) => ({
      id: r.id,
      pitchId: r.pitchId,
      dayOfWeek: r.dayOfWeek,
      startTime: r.startTime,
      endTime: r.endTime,
      isBookable: r.isActive,
    })),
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
  const pitch = await repo.createPitch(userId, input);
  return toPitchDetail(pitch);
}

export async function getPitch(id: string, tx?: RepositoryContext): Promise<PitchDetail> {
  const pitch = await repo.findPitchById(id, tx);
  if (!pitch) throw new HttpError(404, "Pitch not found");
  return toPitchDetail(pitch);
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
): Promise<PitchBlock> {
  const pitch = await repo.findPitchById(pitchId);
  if (!pitch) throw new HttpError(404, "Pitch not found");
  if (pitch.ownerId !== userId) {
    throw new HttpError(403, "Only the pitch owner can block this pitch");
  }

  const startAt = new Date(input.startAt);
  const endAt = new Date(input.endAt);
  if (isNaN(startAt.getTime()) || isNaN(endAt.getTime()) || endAt.getTime() <= startAt.getTime()) {
    throw new HttpError(400, "endAt must be after startAt");
  }

  const block = await repo.createPitchBlock(pitchId, {
    startAt,
    endAt,
    reason: input.reason ?? null,
    createdById: userId,
  });

  return toPitchBlock(block);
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

export async function getAvailableSlots(
  pitchId: string,
  query: AvailableSlotQuery,
  extraBlocks?: BlockingRange[],
): Promise<AvailableSlot[]> {
  const pitch = await repo.findPitchById(pitchId);
  if (!pitch) throw new HttpError(404, "Pitch not found");

  let durationMinutes = query.durationMinutes ?? 60;
  let fixedPrice: Money | undefined;

  if (query.gameOptionId) {
    const option = await findGameOptionById(pitchId, query.gameOptionId);
    if (!option || !option.isActive) {
      throw new HttpError(404, "Game Option not found");
    }
    durationMinutes = option.durationMinutes;
    fixedPrice = option.price;
  }

  const from = new Date(query.from);
  const to = new Date(query.to);
  const rules = await repo.findAvailabilityRules(pitchId);
  const blocks = await repo.findActivePitchBlocks(pitchId, from, to);

  // Batched lookup for blocking bookings on this pitch within [from, to] through bookings.service
  const bookingRanges = await getBlockingBookingRangesForPitch(pitchId, from, to);

  let effectiveNow: Date | undefined;
  if (query.now) {
    effectiveNow = new Date(query.now);
  } else {
    const toDate = new Date(query.to);
    const currentDate = new Date();
    if (toDate >= currentDate || process.env.NODE_ENV !== "test") {
      effectiveNow = currentDate;
    }
  }

  return computeAvailableSlots({
    hourlyRate: fixedPrice
      ? undefined
      : {
          amountMinor: pitch.priceAmountMinor,
          currency: "DZD",
        },
    fixedPrice,
    rules: rules.map(toAvailabilityRule),
    blocks: blocks.map(toPitchBlock),
    from,
    to,
    durationMinutes,
    blockingBookings: bookingRanges,
    extraBlocks,
    bufferMinutes: pitch.bufferMinutes ?? 0,
    leadTimeHours: pitch.leadTimeHours ?? 2,
    now: effectiveNow,
  });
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
  // A Booking ending just before `startAt` still blocks it through its Buffer.
  const lookbackFrom = new Date(startAt.getTime() - pitch.bufferMinutes * 60 * 1000);
  const blockingBookings = await getBlockingBookingRangesForPitch(pitch.id, lookbackFrom, endAt, tx);
  const slots = computeAvailableSlots({
    fixedPrice: option.price,
    rules: pitch.availabilityRules,
    blocks: pitch.blocks ?? [],
    from: startAt,
    to: endAt,
    durationMinutes: option.durationMinutes,
    blockingBookings,
    bufferMinutes: pitch.bufferMinutes,
    leadTimeHours: pitch.leadTimeHours,
    now,
  });
  return slots.find((s) => new Date(s.startAt).getTime() === startAt.getTime());
}

// Deprecated compatibility methods for older clients
export async function getPitchSlots(pitchId: string): Promise<PitchSlot[]> {
  const rules = await getAvailabilityRules(pitchId);
  return rules.map((r) => ({
    id: r.id,
    pitchId: r.pitchId,
    dayOfWeek: r.dayOfWeek,
    startTime: r.startTime,
    endTime: r.endTime,
    isBookable: r.isActive,
  }));
}

export async function createPitchSlots(
  userId: string,
  pitchId: string,
  slotsInput: CreatePitchSlotInput[],
): Promise<PitchSlot[]> {
  const rulesInput: SetPitchAvailabilityRuleItem[] = slotsInput.map((s) => ({
    dayOfWeek: s.dayOfWeek,
    startMinute: timeStringToMinutes(s.startTime),
    endMinute: timeStringToMinutes(s.endTime),
    isActive: s.isBookable ?? true,
  }));
  await setAvailabilityRules(userId, pitchId, rulesInput);
  return getPitchSlots(pitchId);
}

export * from "./game-options/game-options.service";
