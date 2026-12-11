import type { BookingDto, PitchAvailabilityRule } from "@footconnect/shared";

/** Vertical scale of the Pitch board. */
export const BOARD_PX_PER_HOUR = 64;

/** The hours the board covers: minutes since Algiers midnight. */
export interface BoardWindow {
  startMinute: number;
  endMinute: number;
}

/** 09:00 to 23:00, widened by Operating Hours or Bookings outside it. */
export const DEFAULT_BOARD_WINDOW: BoardWindow = { startMinute: 540, endMinute: 1380 };

export interface BoardBlock {
  bookingId: string;
  startMinute: number;
  endMinute: number;
  /** The Booking starts before the board does. */
  clippedStart: boolean;
  /** The Booking ends after the board does, such as one that runs past midnight. */
  clippedEnd: boolean;
}

export interface BoardLane {
  pitchId: string;
  /** Today's Operating Hours, sorted. Empty when the Pitch has none today: the whole lane is shaded. */
  open: { startMinute: number; endMinute: number }[];
  blocks: BoardBlock[];
}

export interface TodayBoard {
  window: BoardWindow;
  lanes: BoardLane[];
  /** Where the now line goes, or null when now is not on the board. */
  nowMinute: number | null;
}

const DAY_MINUTES = 1440;
const BLOCKING = new Set<BookingDto["status"]>(["PENDING_OWNER_CONFIRMATION", "CONFIRMED"]);

/** Minutes since Algiers midnight (fixed UTC+1) at the start of `dateStr`; below 0 or past 1440 on other days. */
export function algiersMinuteOfDay(iso: string, dateStr: string): number {
  const midnight = new Date(`${dateStr}T00:00:00+01:00`).getTime();
  return Math.round((new Date(iso).getTime() - midnight) / 60_000);
}

const clampDay = (minute: number) => Math.min(DAY_MINUTES, Math.max(0, minute));
const floorToHour = (minute: number) => Math.floor(minute / 60) * 60;
const ceilToHour = (minute: number) => Math.ceil(minute / 60) * 60;

export function buildTodayBoard(input: {
  dateStr: string;
  now: Date;
  pitches: readonly {
    id: string;
    rules: readonly Pick<PitchAvailabilityRule, "dayOfWeek" | "startMinute" | "endMinute" | "isActive">[];
  }[];
  bookings: readonly Pick<BookingDto, "id" | "pitchId" | "status" | "startAt" | "endAt">[];
}): TodayBoard {
  const weekday = new Date(`${input.dateStr}T12:00:00+01:00`).getUTCDay();

  const raw = input.pitches.map((pitch) => ({
    pitchId: pitch.id,
    open: pitch.rules
      .filter((r) => r.isActive && r.dayOfWeek === weekday)
      .map((r) => ({ startMinute: r.startMinute, endMinute: r.endMinute }))
      .sort((a, b) => a.startMinute - b.startMinute),
    blocks: input.bookings
      .filter((b) => b.pitchId === pitch.id && BLOCKING.has(b.status))
      .map((b) => ({
        bookingId: b.id,
        startMinute: algiersMinuteOfDay(b.startAt, input.dateStr),
        endMinute: algiersMinuteOfDay(b.endAt, input.dateStr),
      })),
  }));

  const starts = raw.flatMap((lane) => [...lane.open, ...lane.blocks].map((x) => x.startMinute));
  const ends = raw.flatMap((lane) => [...lane.open, ...lane.blocks].map((x) => x.endMinute));
  const window: BoardWindow = {
    startMinute: clampDay(floorToHour(Math.min(DEFAULT_BOARD_WINDOW.startMinute, ...starts))),
    endMinute: clampDay(ceilToHour(Math.max(DEFAULT_BOARD_WINDOW.endMinute, ...ends))),
  };

  const lanes: BoardLane[] = raw.map((lane) => ({
    pitchId: lane.pitchId,
    open: lane.open,
    blocks: lane.blocks.map((b) => ({
      bookingId: b.bookingId,
      startMinute: Math.max(b.startMinute, window.startMinute),
      endMinute: Math.min(b.endMinute, window.endMinute),
      clippedStart: b.startMinute < window.startMinute,
      clippedEnd: b.endMinute > window.endMinute,
    })),
  }));

  const nowMinute = algiersMinuteOfDay(input.now.toISOString(), input.dateStr);
  return {
    window,
    lanes,
    nowMinute: nowMinute >= window.startMinute && nowMinute <= window.endMinute ? nowMinute : null,
  };
}

/** Pixels from the top of the board to `minute`. */
export function boardOffset(minute: number, window: BoardWindow): number {
  return ((minute - window.startMinute) / 60) * BOARD_PX_PER_HOUR;
}
