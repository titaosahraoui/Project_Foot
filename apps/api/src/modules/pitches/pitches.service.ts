import {
  AvailableSlot,
  AvailableSlotQuery,
  BlockingRange,
  CreatePitchBlockInput,
  CreateGameOptionInput,
  CreatePitchInput,
  CreatePitchSlotInput,
  GameOption,
  minutesToTimeString,
  Pitch,
  PitchAvailabilityRule,
  PitchBlock,
  PitchDetail,
  PitchQuery,
  PitchSlot,
  SetPitchAvailabilityRuleItem,
  timeStringToMinutes,
  UpdateGameOptionInput,
  UpdatePitchInput,
} from "@footconnect/shared";
import type { GameOption as GameOptionRecord } from "@prisma/client";
import type { RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import { getBlockingBookingRangesForPitch } from "../bookings/bookings.service";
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

function toPitch(p: PitchWithRulesAndBlocks): Pitch {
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
    isActive: p.isActive,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

function toPitchDetail(p: PitchWithRulesAndBlocks): PitchDetail {
  const rules = p.availabilityRules.map(toAvailabilityRule);
  const blocks = p.blocks.map(toPitchBlock);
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

  const from = new Date(query.from);
  const to = new Date(query.to);
  const rules = await repo.findAvailabilityRules(pitchId);
  const blocks = await repo.findActivePitchBlocks(pitchId, from, to);

  // Batched lookup for blocking bookings on this pitch within [from, to] through bookings.service
  const bookingRanges = await getBlockingBookingRangesForPitch(pitchId, from, to);
  const combinedExtraBlocks: BlockingRange[] = [
    ...(extraBlocks ?? []),
    ...bookingRanges,
  ];

  return computeAvailableSlots({
    hourlyRate: {
      amountMinor: pitch.priceAmountMinor,
      currency: "DZD",
    },
    rules: rules.map(toAvailabilityRule),
    blocks: blocks.map(toPitchBlock),
    from,
    to,
    durationMinutes: query.durationMinutes ?? 60,
    extraBlocks: combinedExtraBlocks,
  });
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

// ---- Game Options ----

const DUPLICATE_ACTIVE_OPTION_MESSAGE =
  "An active Game Option already exists for this Format and Duration";

function toGameOption(o: GameOptionRecord): GameOption {
  return {
    id: o.id,
    pitchId: o.pitchId,
    format: o.format,
    durationMinutes: o.durationMinutes,
    price: { amountMinor: o.priceAmountMinor, currency: "DZD" },
    isActive: o.isActive,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

async function requireOwnedPitch(userId: string, pitchId: string): Promise<void> {
  const pitch = await repo.findPitchById(pitchId);
  if (!pitch) throw new HttpError(404, "Pitch not found");
  if (pitch.ownerId !== userId) {
    throw new HttpError(403, "Only the pitch owner can manage game options for this pitch");
  }
}

export async function listGameOptions(userId: string, pitchId: string): Promise<GameOption[]> {
  await requireOwnedPitch(userId, pitchId);
  const options = await repo.findGameOptionsByPitch(pitchId);
  return options.map(toGameOption);
}

export async function createGameOption(
  userId: string,
  pitchId: string,
  input: CreateGameOptionInput,
): Promise<GameOption> {
  await requireOwnedPitch(userId, pitchId);

  const existing = await repo.findActiveGameOptionForFormatAndDuration(
    pitchId,
    input.format,
    input.durationMinutes,
  );
  if (existing) throw new HttpError(409, DUPLICATE_ACTIVE_OPTION_MESSAGE);

  try {
    const created = await repo.createGameOption(pitchId, {
      format: input.format,
      durationMinutes: input.durationMinutes,
      priceAmountMinor: input.price.amountMinor,
      currency: input.price.currency,
    });
    return toGameOption(created);
  } catch (error) {
    // Two concurrent creates can both pass the check above; the partial unique index settles it.
    if (isUniqueViolation(error)) throw new HttpError(409, DUPLICATE_ACTIVE_OPTION_MESSAGE);
    throw error;
  }
}

export async function updateGameOption(
  userId: string,
  pitchId: string,
  optionId: string,
  input: UpdateGameOptionInput,
): Promise<GameOption> {
  await requireOwnedPitch(userId, pitchId);

  const option = await repo.findGameOptionById(optionId);
  if (!option || option.pitchId !== pitchId) throw new HttpError(404, "Game Option not found");

  // Reactivating must not clash with another active option for the same Format and Duration.
  if (input.isActive === true && !option.isActive) {
    const clash = await repo.findActiveGameOptionForFormatAndDuration(
      pitchId,
      option.format,
      option.durationMinutes,
    );
    if (clash) throw new HttpError(409, DUPLICATE_ACTIVE_OPTION_MESSAGE);
  }

  try {
    const updated = await repo.updateGameOption(optionId, {
      priceAmountMinor: input.price?.amountMinor,
      isActive: input.isActive,
    });
    return toGameOption(updated);
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, DUPLICATE_ACTIVE_OPTION_MESSAGE);
    throw error;
  }
}
