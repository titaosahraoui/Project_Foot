import { ApiError } from "@footconnect/api-client";
import {
  minutesToTimeString,
  WEEKLY_BOOKING_MAX_WEEKS,
  weeklyBookingCheckSchema,
  type CheckWeeklyBookingInput,
  type CreateWeeklyBookingInput,
  type DirectBooking,
  type GameOption,
  type UpdateWeeklyBookingInput,
  type WeeklyBooking,
  type WeeklyBookingCheck,
} from "@footconnect/shared";
import { checkDirectBookingChange, checkNewDirectBooking, customerLabel, type DirectBookingForm } from "./directBookings";
import type { FormCheck } from "./formProblems";
import { formatAlgiersDate } from "./formatTime";

const DAY_MS = 86_400_000;
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Days are Algiers' calendar days, YYYY-MM-DD. */
const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
const weekdayOf = (day: string) => new Date(day).getUTCDay();

/** "Tuesday". */
export const weekdayName = (day: string): string => WEEKDAYS[weekdayOf(day)]!;

/** The latest day a Weekly Booking can end. */
export const lastRepeatDay = (today: string): string => addDays(today, WEEKLY_BOOKING_MAX_WEEKS * 7);

/** 26 dates, or as many as fit before the latest day allowed. Empty while no first day is chosen. */
export function defaultRepeatUntil(firstDay: string, today: string): string {
  if (!firstDay) return "";
  const weeks = Math.floor((Date.parse(lastRepeatDay(today)) - Date.parse(firstDay)) / (7 * DAY_MS));
  return addDays(firstDay, Math.max(0, Math.min(weeks, WEEKLY_BOOKING_MAX_WEEKS - 1)) * 7);
}

/** What is wrong with the last day, or null. A missing first day has its own message. */
export function checkRepeatUntil(until: string, firstDay: string, today: string): string | null {
  const last = lastRepeatDay(today);
  if (!firstDay) return null;
  if (firstDay > last) return `A Weekly Booking starts and ends within ${WEEKLY_BOOKING_MAX_WEEKS} weeks from today.`;
  if (!until) return "Choose the last day.";
  if (until < firstDay) return `Choose ${formatAlgiersDate(firstDay)} or a later day.`;
  return until > last ? `Choose ${formatAlgiersDate(last)} or an earlier day: at most ${WEEKLY_BOOKING_MAX_WEEKS} weeks from today.` : null;
}

/** The first date Extend adds: after the end it has, and none before today. */
export function nextWeeklyDate(weekly: Pick<WeeklyBooking, "dayOfWeek" | "endDay">, today: string): string {
  const next = addDays(weekly.endDay, 1);
  const from = next > today ? next : today;
  return addDays(from, (weekly.dayOfWeek - weekdayOf(from) + 7) % 7);
}

/** Not once it's stopped or its customer is erased, nor when it already runs as far ahead as it can. */
export const canExtend = (weekly: Pick<WeeklyBooking, "dayOfWeek" | "endDay" | "stoppedAt" | "customerName">, today: string): boolean =>
  !weekly.stoppedAt && weekly.customerName !== null && nextWeeklyDate(weekly, today) <= lastRepeatDay(today);

/**
 * What to check for the form as it stands, or null while its time can't be saved. The check is about time only,
 * so it runs before the customer is typed and leaves their details out.
 */
export function weeklyCheckInput(
  form: DirectBookingForm,
  option: GameOption | undefined,
  until: string,
  today: string,
): CheckWeeklyBookingInput | null {
  // The contract wants a name and a price.
  const time = checkNewDirectBooking({ ...form, customerName: "-", customerPhone: "", note: "", priceDzd: "0" }, option, today);
  if (!time.ok || checkRepeatUntil(until, form.dateStr, today)) return null;
  return { first: time.input, endDay: until };
}

type WeeklyDate = WeeklyBookingCheck["dates"][number];

/** A check sorted by what the owner has to do about each date. */
export interface WeeklyPlan {
  free: WeeklyDate[];
  warned: WeeklyDate[];
  clashing: WeeklyDate[];
  /** How many dates are saved once the clashing ones are left out. */
  adds: number;
  leaveOut: NonNullable<CreateWeeklyBookingInput["leaveOut"]>;
  acceptWarnings: boolean;
  /** Names exactly what the owner must agree to, so an answer never counts for another list. Null when all are free. */
  question: string | null;
}

export function planWeeklyDates({ dates }: WeeklyBookingCheck): WeeklyPlan {
  const clashing = dates.filter((d) => d.clashes.length > 0);
  const open = dates.filter((d) => d.clashes.length === 0);
  const warned = open.filter((d) => d.warnings.length > 0);
  return {
    free: open.filter((d) => d.warnings.length === 0),
    warned,
    clashing,
    adds: open.length,
    leaveOut: clashing.map((d) => d.startAt),
    acceptWarnings: warned.length > 0,
    question: clashing.length + warned.length > 0 ? JSON.stringify([clashing, warned]) : null,
  };
}

export const countDates = (count: number): string => `${count} ${count === 1 ? "date" : "dates"}`;
const areDates = (count: number) => `${countDates(count)} ${count === 1 ? "is" : "are"}`;

/** What the owner agrees to, and the submit button once they do. No button when no date is left to save. */
export function agreementCopy({ clashing, warned, adds }: Pick<WeeklyPlan, "clashing" | "warned" | "adds">): { what: string; button: string | null } {
  if (adds === 0) return { what: "Every date is taken or closed.", button: null };
  const what = [
    clashing.length > 0 && `${areDates(clashing.length)} taken or closed.`,
    warned.length > 0 && `${areDates(warned.length)} outside Operating Hours or inside the Buffer.`,
  ];
  return { what: what.filter(Boolean).join(" "), button: clashing.length > 0 ? `Leave out ${clashing.length}, add ${adds}` : "Add anyway" };
}

/** The list that comes back when a date was taken since the check, or null for any other refusal. */
export function readWeeklyCheck(err: unknown): WeeklyBookingCheck | null {
  if (!(err instanceof ApiError)) return null;
  const { code, details } = (err.body ?? {}) as { code?: string; details?: unknown };
  if (code !== "INVENTORY_CONFLICT" && code !== "CONDITIONS_VIOLATION") return null;
  return weeklyBookingCheckSchema.safeParse(details).data ?? null;
}

/** The form as a change to this date and the following ones: the customer, price and note that changed. */
export function checkFollowingChange(
  form: DirectBookingForm,
  option: GameOption | undefined,
  booking: DirectBooking,
  today: string,
): FormCheck<UpdateWeeklyBookingInput> {
  const check = checkDirectBookingChange(form, option, booking, today);
  if (!check.ok) return check;
  const { priceAmountMinor, customerName, customerPhone, note } = check.input;
  const changes = Object.entries({ priceAmountMinor, customerName, customerPhone, note }).filter(([, value]) => value !== undefined);
  if (changes.length === 0) {
    return { ok: false, problems: [{ field: "booking-customer", message: "Change the customer, price or note first." }] };
  }
  return { ok: true, input: { fromDirectBookingId: booking.id, ...Object.fromEntries(changes) } };
}

/** "Tuesday 20:00". */
export const weeklyTime = (weekly: Pick<WeeklyBooking, "dayOfWeek" | "startMinute">): string =>
  `${WEEKDAYS[weekly.dayOfWeek]} ${minutesToTimeString(weekly.startMinute)}`;

/** Today's reminder: "Tuesday 20:00, Karim: 2 dates left". */
export const weeklyEnding = (weekly: Pick<WeeklyBooking, "dayOfWeek" | "startMinute" | "customerName" | "datesLeft">): string =>
  `${weeklyTime(weekly)}, ${customerLabel(weekly)}: ${countDates(weekly.datesLeft)} left`;
