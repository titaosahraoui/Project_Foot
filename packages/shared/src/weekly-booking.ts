import { z } from "zod";
import {
  createDirectBookingSchema,
  directBookingClashSchema,
  directBookingWarningSchema,
  updateDirectBookingSchema,
} from "./direct-booking";
import { currencyCodeSchema, daySchema, matchFormatSchema, utcDateTimeSchema } from "./domain";

/** A Weekly Booking ends at most this many weeks from today. */
export const WEEKLY_BOOKING_MAX_WEEKS = 26;
/** Today warns when this many dates or fewer are left. */
export const WEEKLY_BOOKING_ENDING_DATES = 3;

/** The starts of dates to leave out, because the owner saw them in the check and agreed. */
const leaveOutSchema = z.array(utcDateTimeSchema).max(WEEKLY_BOOKING_MAX_WEEKS + 1).default([]);

/** `first` is the first date, as a Direct Booking. The others repeat it, a week apart. */
export const checkWeeklyBookingSchema = z
  .object({ first: createDirectBookingSchema, endDay: daySchema })
  .strict();
export type CheckWeeklyBookingInput = z.input<typeof checkWeeklyBookingSchema>;
export type CheckWeeklyBookingPayload = z.output<typeof checkWeeklyBookingSchema>;

/** `first.acceptWarnings` is for every date. */
export const createWeeklyBookingSchema = checkWeeklyBookingSchema.extend({ leaveOut: leaveOutSchema });
export type CreateWeeklyBookingInput = z.input<typeof createWeeklyBookingSchema>;
export type CreateWeeklyBookingPayload = z.output<typeof createWeeklyBookingSchema>;

export const checkExtendWeeklyBookingSchema = z.object({ endDay: daySchema }).strict();
export type CheckExtendWeeklyBookingInput = z.infer<typeof checkExtendWeeklyBookingSchema>;

export const extendWeeklyBookingSchema = checkExtendWeeklyBookingSchema.extend({
  leaveOut: leaveOutSchema,
  acceptWarnings: z.boolean().default(false),
});
export type ExtendWeeklyBookingInput = z.input<typeof extendWeeklyBookingSchema>;
export type ExtendWeeklyBookingPayload = z.output<typeof extendWeeklyBookingSchema>;

/**
 * Changes one date and the following ones that are booked and not paid. For one date alone, or to
 * move it, change its Direct Booking.
 */
export const updateWeeklyBookingSchema = updateDirectBookingSchema
  .innerType()
  .pick({ priceAmountMinor: true, customerName: true, customerPhone: true, note: true })
  .extend({ fromDirectBookingId: z.string().uuid() });
export type UpdateWeeklyBookingInput = z.infer<typeof updateWeeklyBookingSchema>;

/**
 * Every date before saving, and what stands in its way. It is also the `details` when saving is
 * refused: 409 INVENTORY_CONFLICT for a clash the owner hasn't left out, 422 CONDITIONS_VIOLATION
 * for a warning they haven't accepted.
 */
export const weeklyBookingCheckSchema = z.object({
  dates: z.array(
    z.object({
      startAt: utcDateTimeSchema,
      endAt: utcDateTimeSchema,
      clashes: z.array(directBookingClashSchema),
      warnings: z.array(directBookingWarningSchema),
    }),
  ),
});
export type WeeklyBookingCheck = z.infer<typeof weeklyBookingCheckSchema>;

export const weeklyBookingSchema = z
  .object({
    id: z.string().uuid(),
    pitchId: z.string().uuid(),
    /** In Algiers. 0 is Sunday. */
    dayOfWeek: z.number().int().min(0).max(6),
    /** In Algiers, from midnight. */
    startMinute: z.number().int().min(0).max(1439),
    durationMinutes: z.number().int().positive(),
    endDay: daySchema,
    gameOptionId: z.string().uuid().nullable(),
    format: matchFormatSchema.nullable(),
    priceAmountMinor: z.number().int().nonnegative().safe(),
    currency: currencyCodeSchema,
    /** Null once erased. */
    customerName: z.string().nullable(),
    customerPhone: z.string().nullable(),
    note: z.string().nullable(),
    stoppedAt: utcDateTimeSchema.nullable(),
    /** The booked dates that haven't started. */
    datesLeft: z.number().int().min(0),
    createdAt: utcDateTimeSchema,
    updatedAt: utcDateTimeSchema,
  })
  .strict();
export type WeeklyBooking = z.infer<typeof weeklyBookingSchema>;

/** Those with 1 to 3 dates left, for Today. One with none left has ended. */
export const endingWeeklyBookingsSchema = z.object({ items: z.array(weeklyBookingSchema) }).strict();
export type EndingWeeklyBookings = z.infer<typeof endingWeeklyBookingsSchema>;
