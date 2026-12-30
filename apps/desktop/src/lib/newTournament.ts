import { ApiError } from "@footconnect/api-client";
import {
  proposeTournamentScheduleSchema,
  timeStringToMinutes,
  TOURNAMENT_MAX_DAYS,
  TOURNAMENT_MAX_PITCHES,
  tournamentScheduleSchema,
  updateTournamentSchema,
  type CheckTournamentScheduleInput,
  type MatchFormat,
  type ProposeTournamentScheduleInput,
  type PublishTournamentInput,
  type TournamentPlaces,
  type TournamentSchedule,
  type TournamentWarning,
} from "@footconnect/shared";
import type { FieldProblem, FormCheck } from "./formProblems";
import { algiersInstant, utcIsoToAlgiersLocal } from "./formatTime";
import { parsePriceDzd } from "./pitchForm";
import { countOf } from "./tournaments";

const DAY_MS = 86_400_000;
const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);

/** The New tournament form as typed. Days are YYYY-MM-DD and times HH:mm, in Algiers. */
export interface NewTournamentForm {
  name: string;
  format: MatchFormat;
  durationMinutes: number;
  places: TournamentPlaces;
  /** In whole dinars. */
  entryFeeDzd: string;
  prize: string;
  note: string;
  closesDay: string;
  closesTime: string;
  pitchIds: string[];
  /** Null until the Host chooses one: the days then follow the closing day. */
  firstDay: string | null;
  lastDay: string | null;
  /** 0 is Sunday. */
  weekdays: number[];
  startTime: string;
  /** At or before `startTime`, it's on the next day. */
  endTime: string;
}

export function newTournamentForm(now: Date): NewTournamentForm {
  return {
    name: "",
    format: "FIVE_A_SIDE",
    durationMinutes: 60,
    places: 8,
    entryFeeDzd: "",
    prize: "",
    note: "",
    closesDay: addDays(utcIsoToAlgiersLocal(now.toISOString()).dateStr, 7),
    closesTime: "20:00",
    pitchIds: [],
    firstDay: null,
    lastDay: null,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    startTime: "18:00",
    endTime: "23:00",
  };
}

export const closesAtOf = ({ closesDay, closesTime }: Pick<NewTournamentForm, "closesDay" | "closesTime">): string | null =>
  closesDay ? algiersInstant(closesDay, closesTime).toISOString() : null;

/** The first and last day on screen. Until the Host changes them: three days after entries close, for one week or two. */
export function offeredDays(form: Pick<NewTournamentForm, "closesDay" | "places" | "firstDay" | "lastDay">): { firstDay: string; lastDay: string } {
  const firstDay = form.firstDay ?? (form.closesDay ? addDays(form.closesDay, 3) : "");
  return { firstDay, lastDay: form.lastDay ?? (firstDay ? addDays(firstDay, form.places === 8 ? 6 : 13) : "") };
}

/** The form's field for each part of the contract, with what to say when the contract refuses it. In field order. */
const DETAIL_PROBLEMS: FieldProblem[] = [
  { field: "tournament-name", message: "Enter a name of 3 to 80 characters." },
  { field: "tournament-fee", message: "Enter the Entry Fee in whole dinars. It can be 0." },
  { field: "tournament-prize", message: "Say what the winner gets, in 280 characters or fewer." },
  { field: "tournament-note", message: "Keep the note to 280 characters or fewer." },
];
const DETAIL_FIELDS: Record<string, string> = {
  name: "tournament-name",
  entryFeeAmountMinor: "tournament-fee",
  prize: "tournament-prize",
  note: "tournament-note",
};

/** Why entries can't close then, or null. */
export function closingProblem(closesAt: string | null, now: Date): string | null {
  if (!closesAt) return "Choose the day entries close.";
  return new Date(closesAt) <= now ? "Choose a time that is still to come." : null;
}

export type TournamentDetails = Omit<PublishTournamentInput, "matches" | "acceptWarnings">;

/** Step 1 as the API takes it, or every problem in field order. */
export function checkDetails(form: NewTournamentForm, now: Date): FormCheck<TournamentDetails> {
  const fee = parsePriceDzd(form.entryFeeDzd);
  const closesAt = closesAtOf(form);
  const details = {
    name: form.name.trim(),
    format: form.format,
    entryFeeAmountMinor: (fee ?? -1) * 100,
    prize: form.prize.trim(),
    ...(form.note.trim() && { note: form.note.trim() }),
  };
  const refused = new Set((updateTournamentSchema.safeParse(details).error?.issues ?? []).map((issue) => DETAIL_FIELDS[String(issue.path[0])]));
  const problems = DETAIL_PROBLEMS.filter((problem) => refused.has(problem.field));
  const closing = closingProblem(closesAt, now);
  if (closing) problems.push({ field: "tournament-closes-day", message: closing });
  if (problems.length > 0 || !closesAt) return { ok: false, problems };
  return { ok: true, input: { ...details, durationMinutes: form.durationMinutes, places: form.places, closesAt } };
}

/** Step 2's Pitches, days and hours as the API takes them, or every problem in field order. */
export function checkScheduleOptions(form: NewTournamentForm): FormCheck<ProposeTournamentScheduleInput> {
  const problems: FieldProblem[] = [];
  const { firstDay, lastDay } = offeredDays(form);
  if (form.pitchIds.length === 0) problems.push({ field: "tournament-pitches", message: "Choose at least one Pitch." });
  else if (form.pitchIds.length > TOURNAMENT_MAX_PITCHES) problems.push({ field: "tournament-pitches", message: `Choose ${TOURNAMENT_MAX_PITCHES} Pitches or fewer.` });

  let days: string[] = [];
  if (!firstDay) problems.push({ field: "tournament-first-day", message: "Choose the first day." });
  else if (!lastDay || lastDay < firstDay) problems.push({ field: "tournament-last-day", message: "Choose the first day or a later one." });
  else if (lastDay >= addDays(firstDay, TOURNAMENT_MAX_DAYS)) problems.push({ field: "tournament-last-day", message: `Choose a day within ${TOURNAMENT_MAX_DAYS} days of the first.` });
  else {
    const all = Array.from({ length: (Date.parse(lastDay) - Date.parse(firstDay)) / DAY_MS + 1 }, (_, i) => addDays(firstDay, i));
    days = all.filter((day) => form.weekdays.includes(new Date(day).getUTCDay()));
    if (days.length === 0) problems.push({ field: "tournament-weekdays", message: "Choose at least one weekday between these days." });
  }

  const closesAt = closesAtOf(form);
  if (problems.length > 0 || !closesAt) return { ok: false, problems };
  const input: ProposeTournamentScheduleInput = {
    places: form.places,
    durationMinutes: form.durationMinutes,
    closesAt,
    pitchIds: form.pitchIds,
    days,
    startMinute: timeStringToMinutes(form.startTime),
    endMinute: timeStringToMinutes(form.endTime),
  };
  return { ok: true, input: proposeTournamentScheduleSchema.parse(input) };
}

/**
 * What the times on screen were proposed for. Other Pitches, days or hours need new times; another closing time
 * doesn't, because the calendar check says whether the first match is still far enough away.
 */
export function timesKey(input: ProposeTournamentScheduleInput): string {
  const { closesAt: _closesAt, ...options } = input;
  return JSON.stringify(options);
}

type PlannedMatch = TournamentSchedule["matches"][number];

export interface MatchTime {
  pitchId: string;
  startAt: string;
}

/** A match at another time, with nothing known yet about what is there. */
export function moveMatch(matches: readonly PlannedMatch[], number: number, { pitchId, startAt }: MatchTime): PlannedMatch[] {
  return matches.map((match) => {
    if (match.number !== number) return match;
    const length = Date.parse(match.endAt) - Date.parse(match.startAt);
    return { ...match, pitchId, startAt, endAt: new Date(Date.parse(startAt) + length).toISOString(), clashes: [], warnings: [] };
  });
}

/** The times on screen, to check against the calendar. */
export function checkInput(form: Pick<NewTournamentForm, "places" | "durationMinutes">, closesAt: string, matches: readonly PlannedMatch[]): CheckTournamentScheduleInput {
  return {
    places: form.places,
    durationMinutes: form.durationMinutes,
    closesAt,
    matches: matches.map(({ number, pitchId, startAt }) => ({ number, pitchId, startAt })),
  };
}

/** What the Host has to look at before publishing. */
export interface ScheduleObstacles {
  clashing: PlannedMatch[];
  warned: PlannedMatch[];
  /** Names exactly what the Host agrees to by publishing, so an answer never counts for other warnings. */
  question: string;
}

export function findObstacles(matches: readonly PlannedMatch[]): ScheduleObstacles {
  const clashing = matches.filter((m) => m.clashes.length > 0);
  const warned = matches.filter((m) => m.warnings.length > 0);
  return { clashing, warned, question: JSON.stringify(warned.map(({ number, warnings }) => [number, warnings])) };
}

/** "2 matches clash. 1 match has a warning.", or null when nothing is in the way. */
export function obstacleCopy({ clashing, warned }: Pick<ScheduleObstacles, "clashing" | "warned">): string | null {
  const matches = (count: number, one: string, many: string) => count > 0 && `${countOf(count, "match", "matches")} ${count === 1 ? one : many}.`;
  return [matches(clashing.length, "clashes", "clash"), matches(warned.length, "has a warning", "have a warning")].filter(Boolean).join(" ") || null;
}

export function tournamentWarningCopy(warning: TournamentWarning, bufferMinutes: number | undefined): string {
  if (warning === "OUTSIDE_OPERATING_HOURS") return "Outside Operating Hours";
  if (warning === "ACROSS_MIDNIGHT") return "Runs across midnight";
  return bufferMinutes ? `Inside the ${bufferMinutes}-minute Buffer` : "Inside the Buffer";
}

/** The schedule that comes back when publishing is refused for a clash or a new warning, or null. */
export function readRefusedSchedule(err: unknown): TournamentSchedule | null {
  if (!(err instanceof ApiError)) return null;
  const { code, details } = (err.body ?? {}) as { code?: string; details?: unknown };
  if (code !== "INVENTORY_CONFLICT" && code !== "CONDITIONS_VIOLATION") return null;
  return tournamentScheduleSchema.safeParse(details).data ?? null;
}

/** The API read the request and said no, so nothing was saved. After any other error it may have been. */
export const isRefusal = (err: unknown): boolean => err instanceof ApiError && err.status >= 400 && err.status < 500;
