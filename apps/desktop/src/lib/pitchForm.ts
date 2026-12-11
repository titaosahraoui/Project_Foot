import type {
  BufferMinutes,
  CreateGameOptionInput,
  CreatePitchInput,
  LeadTimeMinutes,
  MatchFormat,
  PitchSurface,
  UpdatePitchInput,
} from "@footconnect/shared";
import { gameOptionLabel } from "./formatPitch";
import type { FieldProblem, FormCheck } from "./formProblems";

/** The amenities a Pitch Owner can tick on a Pitch, in display order. */
export const AMENITY_OPTIONS = ["LIGHTING", "CHANGING_ROOMS", "SHOWERS", "LOCKERS", "PARKING", "CAFE", "WIFI"] as const;
export type Amenity = (typeof AMENITY_OPTIONS)[number];

export const AMENITY_LABELS: Record<Amenity, string> = {
  LIGHTING: "Floodlights",
  CHANGING_ROOMS: "Changing rooms",
  SHOWERS: "Showers",
  LOCKERS: "Lockers",
  PARKING: "Parking",
  CAFE: "Café",
  WIFI: "Wi-Fi",
};

export const SURFACE_OPTIONS: { value: PitchSurface; label: string }[] = [
  { value: "ARTIFICIAL_TURF", label: "Artificial turf" },
  { value: "NATURAL_GRASS", label: "Natural grass" },
  { value: "INDOOR_PARQUET", label: "Indoor parquet" },
  { value: "CONCRETE", label: "Concrete" },
];

export const FORMAT_OPTIONS: { value: MatchFormat; label: string }[] = [
  { value: "FIVE_A_SIDE", label: "5v5" },
  { value: "SEVEN_A_SIDE", label: "7v7" },
  { value: "ELEVEN_A_SIDE", label: "11v11" },
];

/** Game Option durations: 30-minute steps from 30 to 180 minutes, as the API accepts. */
export const DURATION_OPTIONS = [30, 60, 90, 120, 150, 180] as const;

/** A Game Option's length as copy: "60 min". */
export function durationLabel(minutes: number): string {
  return `${minutes} min`;
}

export const BUFFER_OPTIONS: { value: BufferMinutes; label: string }[] = [
  { value: 0, label: "None" },
  ...([5, 10, 15, 20, 25, 30, 45] as const).map((value) => ({ value, label: `${value} minutes` })),
  { value: 60, label: "1 hour" },
];

export const LEAD_TIME_OPTIONS: { value: LeadTimeMinutes; label: string }[] = [
  { value: 0, label: "Up to kick-off" },
  { value: 30, label: "30 minutes before" },
  ...([60, 120, 180, 240, 360, 720, 1440, 2880] as const).map((value) => ({
    value,
    label: `${value / 60} ${value === 60 ? "hour" : "hours"} before`,
  })),
];

/** One Game Option row on the New Pitch form. `key` only identifies the row in the list. */
export interface GameOptionRow {
  key: string;
  format: MatchFormat;
  durationMinutes: number;
  /** The price as typed, in whole dinars. */
  priceDzd: string;
}

/** The Pitch information both forms share, as typed: the map position is still text. */
export interface PitchInfoForm {
  name: string;
  description: string;
  address: string;
  city: string;
  /** "36.7538, 3.0588", as Google Maps copies it. */
  mapPosition: string;
  surface: PitchSurface;
  amenities: string[];
}

/** The New Pitch form as typed. */
export interface NewPitchForm extends PitchInfoForm {
  bufferMinutes: BufferMinutes;
  leadTimeMinutes: LeadTimeMinutes;
  gameOptions: GameOptionRow[];
}

/** The Details tab as typed. */
export interface PitchDetailsForm extends PitchInfoForm {
  isActive: boolean;
}

const COORDINATE = /^-?\d+(\.\d+)?$/;

/**
 * A map position pasted from Google Maps: "36.7538, 3.0588", with or without the space, in
 * parentheses, or with a space only. Null when it isn't exactly two plain numbers.
 */
export function parseMapPosition(text: string): { lat: number; lng: number } | null {
  const inner = text.trim().replace(/^\((.*)\)$/, "$1").trim();
  if (!inner) return null;
  const parts = inner.split(/\s*,\s*|\s+/);
  if (parts.length !== 2 || !parts.every((part) => COORDINATE.test(part))) return null;
  return { lat: Number(parts[0]), lng: Number(parts[1]) };
}

/** A stored position as the form shows it: "36.7538, 3.0588". */
export function formatMapPosition(lat: number, lng: number): string {
  return `${lat}, ${lng}`;
}

/** A price typed in whole dinars, spaces allowed ("8 500"). Null for anything else. */
export function parsePriceDzd(text: string): number | null {
  const digits = text.replace(/\s+/g, "");
  return /^\d+$/.test(digits) ? Number(digits) : null;
}

const NEXT_DURATIONS = [60, 90, 120, 30, 150, 180] as const;

/** A new Game Option row with the first Format and length no other row uses. */
export function nextGameOptionRow(rows: readonly GameOptionRow[], key: string): GameOptionRow {
  for (const { value: format } of FORMAT_OPTIONS) {
    for (const durationMinutes of NEXT_DURATIONS) {
      if (!rows.some((r) => r.format === format && r.durationMinutes === durationMinutes)) {
        return { key, format, durationMinutes, priceDzd: "" };
      }
    }
  }
  // Every pair is taken: the duplicate check explains it.
  return { key, format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "" };
}

/** The checks both forms share, in field order. */
function checkPitchInfo(form: PitchInfoForm, prefix: string, problems: FieldProblem[]): { lat: number; lng: number } | null {
  const name = form.name.trim();
  if (name.length < 2) problems.push({ field: `${prefix}name`, message: "Enter a name of at least 2 characters." });
  else if (name.length > 100) problems.push({ field: `${prefix}name`, message: "Keep the name to 100 characters or fewer." });

  if (form.description.trim().length > 1000) {
    problems.push({ field: `${prefix}description`, message: "Keep the description to 1,000 characters or fewer." });
  }

  const address = form.address.trim();
  if (address.length < 5) problems.push({ field: `${prefix}address`, message: "Enter the street address, at least 5 characters." });
  else if (address.length > 200) problems.push({ field: `${prefix}address`, message: "Keep the address to 200 characters or fewer." });

  const city = form.city.trim();
  if (city.length < 2) problems.push({ field: `${prefix}city`, message: "Enter the city." });
  else if (city.length > 100) problems.push({ field: `${prefix}city`, message: "Keep the city to 100 characters or fewer." });

  const position = parseMapPosition(form.mapPosition);
  if (!position) {
    problems.push({ field: `${prefix}map-position`, message: "Paste both numbers with a comma between them, like 36.7538, 3.0588." });
    return null;
  }
  if (Math.abs(position.lat) > 90 || Math.abs(position.lng) > 180) {
    problems.push({
      field: `${prefix}map-position`,
      message: "Latitude goes from -90 to 90 and longitude from -180 to 180. Check the order of the two numbers.",
    });
    return null;
  }
  return position;
}

/** The New Pitch form as a `createPitch` body, or every problem in field order. */
export function checkNewPitch(form: NewPitchForm): FormCheck<CreatePitchInput> {
  const problems: FieldProblem[] = [];
  const position = checkPitchInfo(form, "new-pitch-", problems);

  const gameOptions: CreateGameOptionInput[] = [];
  form.gameOptions.forEach((row, index) => {
    const n = index + 1;
    const first = form.gameOptions.findIndex((r) => r.format === row.format && r.durationMinutes === row.durationMinutes);
    if (first < index) {
      problems.push({ field: `option-format-${row.key}`, message: `Game Option ${n} repeats Game Option ${first + 1}. Change its Format or length.` });
    }
    const price = parsePriceDzd(row.priceDzd);
    if (price === null || price <= 0) {
      problems.push({ field: `option-price-${row.key}`, message: `Game Option ${n}: enter a price above 0, in whole dinars.` });
    } else {
      gameOptions.push({ format: row.format, durationMinutes: row.durationMinutes, price: { amountMinor: price * 100, currency: "DZD" } });
    }
  });
  if (form.gameOptions.length === 0) problems.push({ field: "add-option", message: "Add at least one Game Option." });

  if (problems.length > 0 || !position) return { ok: false, problems };
  return {
    ok: true,
    input: {
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      address: form.address.trim(),
      city: form.city.trim(),
      lat: position.lat,
      lng: position.lng,
      surface: form.surface,
      amenities: form.amenities,
      bufferMinutes: form.bufferMinutes,
      leadTimeMinutes: form.leadTimeMinutes,
      photos: [],
      gameOptions,
    },
  };
}

/**
 * The Details tab as an `updatePitch` body, or every problem. An emptied description is sent as ""
 * so it clears.
 */
export function checkPitchDetails(form: PitchDetailsForm): FormCheck<UpdatePitchInput> {
  const problems: FieldProblem[] = [];
  const position = checkPitchInfo(form, "pitch-details-", problems);
  if (problems.length > 0 || !position) return { ok: false, problems };
  return {
    ok: true,
    input: {
      name: form.name.trim(),
      description: form.description.trim(),
      address: form.address.trim(),
      city: form.city.trim(),
      lat: position.lat,
      lng: position.lng,
      surface: form.surface,
      amenities: form.amenities,
      isActive: form.isActive,
    },
  };
}

/**
 * A Game Option added on the Game Options tab, or one whose price is edited (`editingId`): one active
 * Game Option per Format and length, and a price above 0 in whole dinars.
 */
export function checkGameOptionDraft(
  draft: { format: MatchFormat; durationMinutes: number; priceDzd: string },
  active: readonly { id: string; format: MatchFormat; durationMinutes: number }[],
  editingId?: string,
): FormCheck<CreateGameOptionInput> {
  const problems: FieldProblem[] = [];
  const taken = active.some((o) => o.id !== editingId && o.format === draft.format && o.durationMinutes === draft.durationMinutes);
  if (taken) {
    problems.push({
      field: "game-option-format",
      message: `This Pitch already has an active ${gameOptionLabel(draft.format, draft.durationMinutes)} Game Option.`,
    });
  }
  const price = parsePriceDzd(draft.priceDzd);
  if (price === null || price <= 0) problems.push({ field: "game-option-price", message: "Enter a price above 0, in whole dinars." });
  if (problems.length > 0 || price === null) return { ok: false, problems };
  return { ok: true, input: { format: draft.format, durationMinutes: draft.durationMinutes, price: { amountMinor: price * 100, currency: "DZD" } } };
}

/**
 * A new price for a Game Option on the Game Options tab. A price edit never changes which Game Options
 * are active, so only an active option is held to the one-per-Format-and-length rule.
 */
export function checkGameOptionPrice(
  option: { id: string; format: MatchFormat; durationMinutes: number; isActive: boolean },
  priceDzd: string,
  active: readonly { id: string; format: MatchFormat; durationMinutes: number }[],
): FormCheck<CreateGameOptionInput["price"]> {
  const draft = { format: option.format, durationMinutes: option.durationMinutes, priceDzd };
  const check = checkGameOptionDraft(draft, option.isActive ? active : [], option.id);
  return check.ok ? { ok: true, input: check.input.price } : check;
}
