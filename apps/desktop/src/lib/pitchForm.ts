import type {
  BufferMinutes,
  CreateGameOptionInput,
  CreatePitchInput,
  LeadTimeMinutes,
  MatchFormat,
  PitchSurface,
  UpdatePitchInput,
} from "@footconnect/shared";

/** The amenities a Pitch Owner can tick on a Pitch. */
export const AMENITY_OPTIONS = ["SHOWERS", "LIGHTING", "PARKING", "LOCKERS", "CHANGING_ROOMS", "WIFI", "CAFE"] as const;

export const SURFACE_OPTIONS: { value: PitchSurface; label: string }[] = [
  { value: "ARTIFICIAL_TURF", label: "Artificial Turf" },
  { value: "NATURAL_GRASS", label: "Natural Grass" },
  { value: "INDOOR_PARQUET", label: "Indoor Parquet" },
  { value: "CONCRETE", label: "Concrete" },
];

export const FORMAT_OPTIONS: { value: MatchFormat; label: string }[] = [
  { value: "FIVE_A_SIDE", label: "5-a-side (5v5)" },
  { value: "SEVEN_A_SIDE", label: "7-a-side (7v7)" },
  { value: "ELEVEN_A_SIDE", label: "11-a-side (11v11)" },
];

/** Game Option durations: 30-minute steps from 30 to 180 minutes, as the API accepts. */
export const DURATION_OPTIONS = [30, 60, 90, 120, 150, 180] as const;

export const BUFFER_OPTIONS: { value: BufferMinutes; label: string }[] = [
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

export const LEAD_TIME_OPTIONS: { value: LeadTimeMinutes; label: string }[] = [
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

/** One Game Option row on the New Pitch form. `key` only identifies the row in the list. */
export interface GameOptionRow {
  key: string;
  format: MatchFormat;
  durationMinutes: number;
  /** The price as typed, in DZD (major units). */
  priceDzd: string;
}

/** The Pitch information both forms share, as typed: coordinates are still text. */
export interface PitchInfoForm {
  name: string;
  description: string;
  address: string;
  city: string;
  lat: string;
  lng: string;
  surface: PitchSurface;
  amenities: string[];
}

/** The New Pitch form as typed: coordinates and prices are still text. */
export interface NewPitchForm extends PitchInfoForm {
  bufferMinutes: BufferMinutes;
  leadTimeMinutes: LeadTimeMinutes;
  gameOptions: GameOptionRow[];
}

export type FormResult<T> = { ok: true; input: T } | { ok: false; error: string };

/** Typed text as a number: null when empty or not wholly a number ("36.7x" is not 36.7). */
function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

/** The New Pitch form as a `createPitch` body, or the first problem to show. */
export function buildCreatePitchInput(form: NewPitchForm): FormResult<CreatePitchInput> {
  const lat = parseNumber(form.lat);
  const lng = parseNumber(form.lng);
  if (lat === null || lng === null) return { ok: false, error: "Latitude and Longitude must be valid numbers." };

  if (form.gameOptions.length === 0) return { ok: false, error: "A Pitch needs at least one Game Option." };
  const gameOptions: CreateGameOptionInput[] = [];
  for (const row of form.gameOptions) {
    const priceDzd = parseNumber(row.priceDzd);
    if (priceDzd === null || priceDzd <= 0) return { ok: false, error: "All Game Option prices must be greater than zero." };
    gameOptions.push({
      format: row.format,
      durationMinutes: row.durationMinutes,
      price: { amountMinor: Math.round(priceDzd * 100), currency: "DZD" },
    });
  }

  return {
    ok: true,
    input: {
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      address: form.address.trim(),
      city: form.city.trim(),
      lat,
      lng,
      surface: form.surface,
      amenities: form.amenities,
      bufferMinutes: form.bufferMinutes,
      leadTimeMinutes: form.leadTimeMinutes,
      gameOptions,
      photos: [],
    },
  };
}

/** The Details tab as typed: coordinates are still text. */
export interface PitchDetailsForm extends PitchInfoForm {
  isActive: boolean;
}

/**
 * The Details tab as an `updatePitch` body, or the first problem to show. An emptied description is
 * sent as "" so it clears (the web editor sent nothing, so a description could never be removed).
 */
export function buildPitchDetailsUpdate(form: PitchDetailsForm): FormResult<UpdatePitchInput> {
  const lat = parseNumber(form.lat);
  if (lat === null || lat < -90 || lat > 90) return { ok: false, error: "Latitude must be between -90 and 90." };
  const lng = parseNumber(form.lng);
  if (lng === null || lng < -180 || lng > 180) return { ok: false, error: "Longitude must be between -180 and 180." };

  return {
    ok: true,
    input: {
      name: form.name.trim(),
      description: form.description.trim(),
      address: form.address.trim(),
      city: form.city.trim(),
      lat,
      lng,
      surface: form.surface,
      amenities: form.amenities,
      isActive: form.isActive,
    },
  };
}
