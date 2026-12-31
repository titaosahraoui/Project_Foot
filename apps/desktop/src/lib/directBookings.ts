import { ApiError } from "@footconnect/api-client";
import {
  createDirectBookingSchema,
  directBookingClashSchema,
  directBookingWarningsSchema,
  type BookingDetailDto,
  type CreateDirectBookingInput,
  type DirectBooking,
  type DirectBookingClash,
  type DirectBookingWarning,
  type GameOption,
  type MatchFormat,
  type UpdateDirectBookingInput,
} from "@footconnect/shared";
import type { BookingTone } from "./bookingPresentation";
import type { FieldProblem, FormCheck } from "./formProblems";
import { algiersInstant, formatAlgiersDateTime, formatAlgiersTime, utcIsoToAlgiersLocal } from "./formatTime";
import { parsePriceDzd } from "./pitchForm";

const HALF_HOUR_MS = 30 * 60_000;

/** The Game choice for a Format, Duration and Price the owner types. */
export const OTHER_GAME = "other";

/** The New booking form as typed. The Pitch, day and time are Algiers', whatever zone this PC uses. */
export interface DirectBookingForm {
  pitchId: string;
  /** YYYY-MM-DD. */
  dateStr: string;
  /** HH:mm, on the half-hour. */
  timeStr: string;
  /** A Game Option's id, `OTHER_GAME`, or null for the Pitch's first Game Option. */
  game: string | null;
  /** For `OTHER_GAME`. Empty when the owner doesn't say. */
  format: MatchFormat | "";
  durationMinutes: number;
  /** In whole dinars, or null for the Game Option's own price. */
  priceDzd: string | null;
  customerName: string;
  customerPhone: string;
  note: string;
}

/** What New booking opens with: a click on the board gives the Pitch and the time. */
export interface NewBookingStart {
  pitchId?: string;
  startAt?: string;
  /** A day without a time, from the Schedule. */
  dateStr?: string;
}

export function newDirectBookingForm(start: NewBookingStart & { pitchId: string }, now: Date): DirectBookingForm {
  const nextHalfHour = new Date(Math.ceil(now.getTime() / HALF_HOUR_MS) * HALF_HOUR_MS).toISOString();
  const { dateStr, timeStr } = utcIsoToAlgiersLocal(start.startAt ?? nextHalfHour);
  return {
    pitchId: start.pitchId,
    dateStr: start.dateStr ?? dateStr,
    timeStr,
    game: null,
    format: "",
    durationMinutes: 60,
    priceDzd: null,
    customerName: "",
    customerPhone: "",
    note: "",
  };
}

/** A Direct Booking as the form shows it. Its Game Option reads as Other once the Pitch no longer offers it. */
export function changedDirectBookingForm(booking: DirectBooking, options: readonly GameOption[]): DirectBookingForm {
  return {
    pitchId: booking.pitchId,
    ...utcIsoToAlgiersLocal(booking.startAt),
    game: options.some((o) => o.id === booking.gameOptionId) ? booking.gameOptionId : OTHER_GAME,
    format: booking.format ?? "",
    durationMinutes: booking.durationMinutes,
    priceDzd: String(booking.priceAmountMinor / 100),
    customerName: booking.customerName ?? "",
    customerPhone: booking.customerPhone ?? "",
    note: booking.note ?? "",
  };
}

/** The Game Option the form stands on, or undefined for Other. */
export function chosenGameOption(form: Pick<DirectBookingForm, "game">, options: readonly GameOption[]): GameOption | undefined {
  return form.game === null ? options[0] : options.find((o) => o.id === form.game);
}

/** The price field's text: what was typed, else the Game Option's price. */
export function shownPrice(form: Pick<DirectBookingForm, "priceDzd">, option: GameOption | undefined): string {
  return form.priceDzd ?? (option ? String(option.price.amountMinor / 100) : "");
}

/** The form's field for each part of the API's input, with what to say when the contract refuses it. */
const CONTRACT_PROBLEMS: Record<string, FieldProblem> = {
  customerName: { field: "booking-customer", message: "Enter the customer's name." },
  customerPhone: { field: "booking-phone", message: "Enter a phone number, like 0550 12 34 56, or leave it empty." },
  priceAmountMinor: { field: "booking-price", message: "Enter a lower price." },
  note: { field: "booking-note", message: "Keep the note shorter." },
};
const FIELD_ORDER = ["booking-date", "booking-customer", "booking-phone", "booking-price", "booking-note"];

/** The form as a `createDirectBooking` body, or every problem in field order. */
export function checkNewDirectBooking(
  form: DirectBookingForm,
  option: GameOption | undefined,
  todayStr: string,
  movedFrom?: string,
): FormCheck<CreateDirectBookingInput> {
  const problems: FieldProblem[] = [];
  const startAt = form.dateStr ? algiersInstant(form.dateStr, form.timeStr).toISOString() : undefined;
  if (!startAt) problems.push({ field: "booking-date", message: "Choose a day." });
  else if (startAt !== movedFrom && form.dateStr < todayStr) problems.push({ field: "booking-date", message: "Choose today or a later day." });

  const price = parsePriceDzd(shownPrice(form, option));
  if (price === null) problems.push({ field: "booking-price", message: "Enter the price in whole dinars. It can be 0." });

  const input: CreateDirectBookingInput = {
    pitchId: form.pitchId,
    startAt: startAt ?? new Date(0).toISOString(),
    ...(option ? { gameOptionId: option.id } : { durationMinutes: form.durationMinutes, ...(form.format && { format: form.format }) }),
    priceAmountMinor: (price ?? 0) * 100,
    customerName: form.customerName.trim(),
    ...(form.customerPhone.trim() && { customerPhone: form.customerPhone.trim() }),
    ...(form.note.trim() && { note: form.note.trim() }),
  };
  for (const issue of createDirectBookingSchema.safeParse(input).error?.issues ?? []) {
    const problem = CONTRACT_PROBLEMS[String(issue.path[0])];
    if (problem && !problems.some((p) => p.field === problem.field)) problems.push(problem);
  }
  if (problems.length > 0) {
    return { ok: false, problems: problems.sort((a, b) => FIELD_ORDER.indexOf(a.field) - FIELD_ORDER.indexOf(b.field)) };
  }
  return { ok: true, input };
}

/** The form as an `updateDirectBooking` body with only what changed, or every problem. */
export function checkDirectBookingChange(
  form: DirectBookingForm,
  option: GameOption | undefined,
  booking: DirectBooking,
  todayStr: string,
): FormCheck<UpdateDirectBookingInput> {
  // A price that wasn't touched may not be whole dinars, so it isn't checked as one.
  const samePrice = form.priceDzd === String(booking.priceAmountMinor / 100);
  const check = checkNewDirectBooking(samePrice ? { ...form, priceDzd: "0" } : form, option, todayStr, booking.startAt);
  if (!check.ok) return check;
  const next = check.input;

  const input: UpdateDirectBookingInput = {};
  if (next.startAt !== booking.startAt) input.startAt = next.startAt;
  if (option) {
    if (option.id !== booking.gameOptionId) input.gameOptionId = option.id;
  } else {
    if (form.durationMinutes !== booking.durationMinutes) input.durationMinutes = form.durationMinutes;
    if ((form.format || null) !== booking.format) input.format = form.format || null;
  }
  // With a new Game Option the API would take its price, so the one on screen always goes along.
  if (!samePrice) input.priceAmountMinor = next.priceAmountMinor;
  else if (input.gameOptionId) input.priceAmountMinor = booking.priceAmountMinor;
  if (next.customerName !== booking.customerName) input.customerName = next.customerName;
  if ((next.customerPhone ?? null) !== booking.customerPhone) input.customerPhone = next.customerPhone ?? null;
  if ((next.note ?? null) !== booking.note) input.note = next.note ?? null;
  return { ok: true, input };
}

/** Why the API refused a time: something has it, or the owner should know something first. */
export type Obstacle =
  | { kind: "clash"; clash: DirectBookingClash }
  | { kind: "warnings"; warnings: readonly DirectBookingWarning[] };

export function readObstacle(err: unknown): Obstacle | null {
  if (!(err instanceof ApiError)) return null;
  const { code, details } = (err.body ?? {}) as { code?: string; details?: unknown };
  if (code === "INVENTORY_CONFLICT") {
    const clash = directBookingClashSchema.safeParse(details);
    return clash.success ? { kind: "clash", clash: clash.data } : null;
  }
  const warned = code === "CONDITIONS_VIOLATION" ? directBookingWarningsSchema.safeParse(details) : null;
  return warned?.success ? { kind: "warnings", warnings: warned.data.warnings } : null;
}

export const CLASH_KINDS: Record<DirectBookingClash["kind"], string> = {
  BOOKING: "Booking",
  DIRECT_BOOKING: "Direct Booking",
  CLOSURE: "Closure",
  TOURNAMENT_MATCH: "Tournament match",
};

/** What is known of the thing in the way, once loaded. */
export interface ClashDetail {
  status?: BookingDetailDto["status"] | DirectBooking["status"];
  challengerTeam?: { name: string } | null;
  opponentTeam?: { name: string } | null;
  customerName?: string | null;
  reason?: string | null;
  /** Null for the Booking of a tournament match. */
  challengeId?: string | null;
}

/** What has the time, how to get past it, and the button that opens it. */
export function clashCopy(clash: DirectBookingClash, detail?: ClashDetail): { what: string; wayOut: string; action: string | null } {
  if (clash.kind === "CLOSURE") {
    const range = `${formatAlgiersDateTime(clash.startAt)} to ${formatAlgiersDateTime(clash.endAt)}`;
    return {
      what: `The Pitch is closed from ${range}${detail?.reason ? `: ${detail.reason}` : ""}.`,
      wayOut: "Choose another time, or remove the Closure.",
      action: "Open the Closures",
    };
  }
  const status = detail?.status;
  if (status && status !== "PENDING_OWNER_CONFIRMATION" && status !== "CONFIRMED" && status !== "BOOKED") {
    return { what: "That time is free now.", wayOut: "You can save again.", action: null };
  }
  const time = `${formatAlgiersTime(clash.startAt)} to ${formatAlgiersTime(clash.endAt)}`;
  const teams = detail?.challengerTeam && detail.opponentTeam ? `${detail.challengerTeam.name} v ${detail.opponentTeam.name}` : null;
  if (clash.kind === "TOURNAMENT_MATCH" || detail?.challengeId === null) {
    return { what: `A tournament match${teams ? `, ${teams},` : ""} has ${time}.`, wayOut: "Choose another time.", action: null };
  }
  if (clash.kind === "DIRECT_BOOKING") {
    return {
      what: `${detail?.customerName ?? "A Direct Booking"} has ${time}.`,
      wayOut: "Choose another time, or change or cancel that Direct Booking.",
      action: "Open the Direct Booking",
    };
  }
  if (status === "PENDING_OWNER_CONFIRMATION") {
    return {
      what: `${teams ?? "A request"} asked for ${time}.`,
      wayOut: "Decline the request first, or choose another time.",
      action: "Open the request",
    };
  }
  return {
    what: teams ? `${teams} have ${time}.` : `A Booking has ${time}.`,
    wayOut: "Choose another time, or cancel that Booking.",
    action: "Open the Booking",
  };
}

/** What the owner should know before taking a time anyway. */
export function warningCopy(warnings: readonly DirectBookingWarning[], bufferMinutes: number): string {
  const copy: Record<DirectBookingWarning, string> = {
    OUTSIDE_OPERATING_HOURS: "This time is outside the Pitch's Operating Hours.",
    INSIDE_BUFFER: `It starts inside the ${bufferMinutes}-minute Buffer after another booking.`,
  };
  return warnings.map((w) => copy[w]).join(" ");
}

export const customerLabel = (booking: Pick<DirectBooking, "customerName">): string => booking.customerName ?? "Customer erased";

/** A Direct Booking's state in the owner's words. It always says Direct, so its colour never stands alone. */
export function directBookingStatus(
  booking: Pick<DirectBooking, "status" | "startAt" | "endAt">,
  now: Date,
): { label: string; tone: BookingTone } {
  if (booking.status === "CANCELLED") return { label: "Direct, cancelled", tone: "closed" };
  if (booking.status === "DID_NOT_COME") return { label: "Direct, didn't come", tone: "closed" };
  const t = now.getTime();
  if (t >= new Date(booking.endAt).getTime()) return { label: "Direct, played", tone: "direct" };
  return { label: hasStarted(booking, now) ? "Direct, playing now" : "Direct", tone: "direct" };
}

/** A board block's status line: Direct, plus the payment while it is still due. */
export function directBlockStatus(
  booking: Pick<DirectBooking, "status" | "startAt" | "endAt" | "paymentStatus">,
  now: Date,
): { label: string; tone: BookingTone } {
  if (booking.paymentStatus === "UNPAID") return { label: "Direct, not paid yet", tone: "direct" };
  return directBookingStatus(booking, now);
}

/** "Didn't come" is for a customer whose time has started; before that, the owner cancels. */
export function hasStarted(booking: Pick<DirectBooking, "startAt">, now: Date): boolean {
  return now.getTime() >= new Date(booking.startAt).getTime();
}
