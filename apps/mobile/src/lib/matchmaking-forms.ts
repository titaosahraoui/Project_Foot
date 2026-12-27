import {
  AVAILABILITY_MAX_DURATION_MINUTES,
  AVAILABILITY_MAX_ELO_TOLERANCE,
  AVAILABILITY_MAX_RADIUS_KM,
  AVAILABILITY_MESSAGE_MAX_LENGTH,
  AVAILABILITY_MIN_DURATION_MINUTES,
  AVAILABILITY_MIN_ELO_TOLERANCE,
  AVAILABILITY_MIN_LEAD_TIME_HOURS,
  AVAILABILITY_MIN_RADIUS_KM,
  buildCreateTeamAvailabilitySchema,
  CITIES,
  DEFAULT_CITY,
  isInCity,
  updateTeamAvailabilitySchema,
  type City,
  type Coordinates,
  type CreateTeamAvailabilityInput,
  type MatchFormat,
  type TeamAvailability,
  type UpdateTeamAvailabilityInput,
} from "@footconnect/shared";
import { ALGIERS_OFFSET_MS, algiersToUtcIso } from "./algiers-time";
import { formatDay } from "./time-words";
import type { FieldProblem, FormCheck } from "./form-problems";

/** New window's fields, as the form holds them. Day and time are in Algiers. */
export interface WindowValues {
  teamId: string;
  format: MatchFormat;
  /** YYYY-MM-DD in Algiers */
  day: string;
  /** HH:mm in Algiers */
  time: string;
  durationMinutes: number;
  city: City;
  radiusKm: number;
  eloTolerance: number;
  message: string;
}

const HOUR_MS = 60 * 60 * 1000;
const MESSAGE_TOO_LONG = `Use ${AVAILABILITY_MESSAGE_MAX_LENGTH} characters or fewer.`;

/** The window's start in UTC ms, or NaN when the day or time can't be read. */
function algiersStartMs(day: string, time: string): number {
  try {
    return Date.parse(algiersToUtcIso(day, time));
  } catch {
    return Number.NaN;
  }
}

type Ctx = { now: Date };

/**
 * The cities a window can search in: its Team's, then the Captain's own, those that are open. An API
 * from before cities sends none. A Team whose city closed still has it, so the API can say why not.
 */
export function windowCities({
  teamCity = DEFAULT_CITY,
  playerCities = [],
  openCities,
}: {
  teamCity: City | undefined;
  playerCities: readonly City[] | undefined;
  openCities: readonly City[] | undefined;
}): City[] {
  const open = [...new Set([teamCity, ...playerCities])].filter((city) => openCities?.includes(city) ?? true);
  return open.length > 0 ? open : [teamCity];
}

/** Where the API starts a search in a city, in words: the Captain's location only when they're in it. */
export function searchStartWords(city: City, saved: Coordinates | null): string {
  return saved && isInCity(saved, city)
    ? "The search starts from your location."
    : `The search starts from the centre of ${CITIES[city].name}.`;
}

/**
 * Checks a window before it's published or saved. A new window starts at least 6 h from now.
 * An edited window may keep its start as long as it hasn't passed; a changed start needs the 6 h.
 * An edit sends the city and the message only when they changed. Another city moves where the search
 * starts, and a message sent back from an old form could restore one that was erased.
 */
export function checkWindow(v: WindowValues, ctx: Ctx): FormCheck<CreateTeamAvailabilityInput>;
export function checkWindow(
  v: WindowValues,
  ctx: Ctx,
  existing: Pick<TeamAvailability, "startAt" | "city" | "message">,
): FormCheck<UpdateTeamAvailabilityInput>;
export function checkWindow(
  v: WindowValues,
  ctx: Ctx,
  existing?: Pick<TeamAvailability, "startAt" | "city" | "message">,
): FormCheck<CreateTeamAvailabilityInput | UpdateTeamAvailabilityInput> {
  const problems: FieldProblem[] = [];
  const startMs = algiersStartMs(v.day, v.time);
  if (Number.isNaN(startMs)) return { ok: false, problems: [{ field: "time", message: "Choose a day and a time." }] };
  const startAt = new Date(startMs).toISOString();
  const endAt = new Date(startMs + v.durationMinutes * 60_000).toISOString();
  const unchangedStart = existing !== undefined && Date.parse(existing.startAt) === startMs;

  if (startMs <= ctx.now.getTime()) {
    problems.push({ field: "time", message: "Choose a time that hasn't passed." });
  } else if (!unchangedStart && startMs < ctx.now.getTime() + AVAILABILITY_MIN_LEAD_TIME_HOURS * HOUR_MS) {
    problems.push({ field: "time", message: `Choose a time at least ${AVAILABILITY_MIN_LEAD_TIME_HOURS} h from now.` });
  }
  if (v.durationMinutes < AVAILABILITY_MIN_DURATION_MINUTES || v.durationMinutes > AVAILABILITY_MAX_DURATION_MINUTES) {
    problems.push({
      field: "durationMinutes",
      message: `Choose between ${AVAILABILITY_MIN_DURATION_MINUTES} and ${AVAILABILITY_MAX_DURATION_MINUTES} min.`,
    });
  }
  if (v.radiusKm < AVAILABILITY_MIN_RADIUS_KM || v.radiusKm > AVAILABILITY_MAX_RADIUS_KM) {
    problems.push({ field: "radiusKm", message: `Choose between ${AVAILABILITY_MIN_RADIUS_KM} and ${AVAILABILITY_MAX_RADIUS_KM} km.` });
  }
  if (v.eloTolerance < AVAILABILITY_MIN_ELO_TOLERANCE || v.eloTolerance > AVAILABILITY_MAX_ELO_TOLERANCE) {
    problems.push({
      field: "eloTolerance",
      message: `Choose between ${AVAILABILITY_MIN_ELO_TOLERANCE} and ${AVAILABILITY_MAX_ELO_TOLERANCE}.`,
    });
  }
  const message = v.message.trim();
  if (message.length > AVAILABILITY_MESSAGE_MAX_LENGTH) problems.push({ field: "message", message: MESSAGE_TOO_LONG });
  if (problems.length > 0) return { ok: false, problems };

  const shared = { startAt, endAt, format: v.format, radiusKm: v.radiusKm, eloTolerance: v.eloTolerance };
  if (existing) {
    const input: UpdateTeamAvailabilityInput = {
      ...shared,
      ...(v.city !== existing.city ? { city: v.city } : {}),
      ...(message !== (existing.message ?? "") ? { message: message || null } : {}),
    };
    const parsed = updateTeamAvailabilitySchema.safeParse(input);
    return parsed.success ? { ok: true, input } : { ok: false, problems: [{ field: "time", message: "Check the window's time." }] };
  }
  const input: CreateTeamAvailabilityInput = {
    ...shared,
    teamId: v.teamId,
    city: v.city,
    ...(message ? { message } : {}),
  };
  const parsed = buildCreateTeamAvailabilitySchema(() => ctx.now).safeParse(input);
  return parsed.success ? { ok: true, input } : { ok: false, problems: [{ field: "time", message: "Check the window's time." }] };
}

/** A challenge's optional message: left out when empty, trimmed, at most 280 characters. */
export function checkChallengeMessage(message: string): FormCheck<{ message?: string }> {
  const trimmed = message.trim();
  if (trimmed.length > AVAILABILITY_MESSAGE_MAX_LENGTH) {
    return { ok: false, problems: [{ field: "message", message: MESSAGE_TOO_LONG }] };
  }
  return { ok: true, input: trimmed ? { message: trimmed } : {} };
}

/** One choice in a select or a toggle group. */
export interface Choice {
  value: string;
  label: string;
}

const DAY_MS = 24 * HOUR_MS;

/** The Algiers calendar day of a moment, as YYYY-MM-DD. */
function algiersDay(ms: number): string {
  return new Date(ms + ALGIERS_OFFSET_MS).toISOString().slice(0, 10);
}

/** New window's days: today in Algiers and the 13 after it, as "Today", "Tomorrow", "Sun 13 Dec". */
export function dayChoices(now: Date, count = 14): Choice[] {
  return Array.from({ length: count }, (_, i) => {
    const value = algiersDay(now.getTime() + i * DAY_MS);
    return { value, label: formatDay(algiersToUtcIso(value, "12:00"), now) };
  });
}

/** Every half hour of the day, on a 24-hour clock. */
export function timeChoices(): Choice[] {
  return Array.from({ length: 48 }, (_, i) => {
    const value = `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 === 0 ? "00" : "30"}`;
    return { value, label: value };
  });
}

/** A new window's start: the first whole Algiers hour at least 7 h from now, clear of the 6 h lead time. */
export function windowDefaults(now: Date): { day: string; time: string } {
  const startMs = Math.ceil((now.getTime() + 7 * HOUR_MS) / HOUR_MS) * HOUR_MS;
  const wall = new Date(startMs + ALGIERS_OFFSET_MS);
  return { day: algiersDay(startMs), time: `${String(wall.getUTCHours()).padStart(2, "0")}:00` };
}
