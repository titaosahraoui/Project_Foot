import { z } from "zod";
import {
  BOOKING_MESSAGE_MAX_LENGTH,
  offlinePaymentStatusSchema,
  QUERY_RANGE_MAX_DAYS,
} from "./booking";
import { paginationQuerySchema } from "./common";
import { currencyCodeSchema, matchFormatSchema, utcDateTimeSchema } from "./domain";
import { gameOptionDurationSchema } from "./game-option";

/** A customer's details are erased this many months after their Direct Booking ends. */
export const DIRECT_BOOKING_CUSTOMER_KEPT_MONTHS = 12;

const HALF_HOUR_MS = 30 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The largest amount the database column holds. */
const PRICE_MAX_MINOR = 2_147_483_647;

/** Only BOOKED occupies its time. The other two free it at once. */
export const directBookingStatusSchema = z.enum(["BOOKED", "CANCELLED", "DID_NOT_COME"]);
export type DirectBookingStatus = z.infer<typeof directBookingStatusSchema>;

const customerNameSchema = z.string().trim().min(1, "Enter the customer's name").max(80);
const customerPhoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[\d ().-]{5,24}$/, "Enter a phone number");
const noteSchema = z.string().trim().max(BOOKING_MESSAGE_MAX_LENGTH);
export const priceAmountMinorSchema = z.number().int().nonnegative().max(PRICE_MAX_MINOR);
/** Algiers is a whole number of hours from UTC, so its half-hours are UTC's. */
export const isOnHalfHour = (startAt: string) => new Date(startAt).getTime() % HALF_HOUR_MS === 0;
const startAtSchema = utcDateTimeSchema.refine(isOnHalfHour, {
  message: "A Direct Booking starts on the half-hour",
});

const GAME_OPTION_SETS_BOTH = {
  message: "A Game Option sets the Format and the Duration",
  path: ["gameOptionId"],
};

/** With a Game Option, its Format, Duration and Price are copied, and only the Price can differ. */
export const createDirectBookingSchema = z
  .object({
    pitchId: z.string().uuid(),
    startAt: startAtSchema,
    gameOptionId: z.string().uuid().optional(),
    format: matchFormatSchema.optional(),
    durationMinutes: gameOptionDurationSchema.optional(),
    priceAmountMinor: priceAmountMinorSchema.optional(),
    customerName: customerNameSchema,
    customerPhone: customerPhoneSchema.optional(),
    note: noteSchema.optional(),
    /** The owner has seen the warnings (outside Operating Hours, inside a Buffer) and goes ahead. */
    acceptWarnings: z.boolean().default(false),
  })
  .strict()
  .refine((d) => !d.gameOptionId || (!d.format && !d.durationMinutes), GAME_OPTION_SETS_BOTH)
  .refine((d) => d.gameOptionId || d.durationMinutes !== undefined, {
    message: "Choose a Game Option or a Duration",
    path: ["durationMinutes"],
  })
  .refine((d) => d.gameOptionId || d.priceAmountMinor !== undefined, {
    message: "Choose a Game Option or a Price",
    path: ["priceAmountMinor"],
  });
export type CreateDirectBookingInput = z.input<typeof createDirectBookingSchema>;
export type CreateDirectBookingPayload = z.output<typeof createDirectBookingSchema>;

/** What isn't sent stays as it is. The Pitch never changes: cancel, and add one on the other Pitch. */
export const updateDirectBookingSchema = z
  .object({
    startAt: startAtSchema.optional(),
    gameOptionId: z.string().uuid().optional(),
    format: matchFormatSchema.nullable().optional(),
    durationMinutes: gameOptionDurationSchema.optional(),
    priceAmountMinor: priceAmountMinorSchema.optional(),
    customerName: customerNameSchema.optional(),
    customerPhone: customerPhoneSchema.nullable().optional(),
    note: noteSchema.nullable().optional(),
    acceptWarnings: z.boolean().default(false),
  })
  .strict()
  .refine(
    (d) => !d.gameOptionId || (d.format === undefined && d.durationMinutes === undefined),
    GAME_OPTION_SETS_BOTH,
  );
export type UpdateDirectBookingInput = z.input<typeof updateDirectBookingSchema>;
export type UpdateDirectBookingPayload = z.output<typeof updateDirectBookingSchema>;

export const updateDirectBookingPaymentSchema = z
  .object({ paymentStatus: offlinePaymentStatusSchema })
  .strict();
export type UpdateDirectBookingPaymentInput = z.infer<typeof updateDirectBookingPaymentSchema>;

export const listDirectBookingsQuerySchema = paginationQuerySchema
  .extend({
    pitchId: z.string().uuid().optional(),
    status: directBookingStatusSchema.optional(),
    from: utcDateTimeSchema,
    to: utcDateTimeSchema,
  })
  .strict()
  .refine(
    (query) => {
      const length = new Date(query.to).getTime() - new Date(query.from).getTime();
      return length > 0 && length <= QUERY_RANGE_MAX_DAYS * DAY_MS;
    },
    { message: `to must be after from, by at most ${QUERY_RANGE_MAX_DAYS} days`, path: ["to"] },
  );
export type ListDirectBookingsInput = z.input<typeof listDirectBookingsQuerySchema>;
export type ListDirectBookingsQuery = z.output<typeof listDirectBookingsQuerySchema>;

export const directBookingSchema = z
  .object({
    id: z.string().uuid(),
    pitchId: z.string().uuid(),
    /** The Weekly Booking it belongs to, if any. */
    weeklyBookingId: z.string().uuid().nullable(),
    startAt: utcDateTimeSchema,
    endAt: utcDateTimeSchema,
    durationMinutes: z.number().int().positive(),
    gameOptionId: z.string().uuid().nullable(),
    format: matchFormatSchema.nullable(),
    priceAmountMinor: z.number().int().nonnegative().safe(),
    currency: currencyCodeSchema,
    /** Null once erased. */
    customerName: z.string().nullable(),
    customerPhone: z.string().nullable(),
    note: z.string().nullable(),
    status: directBookingStatusSchema,
    paymentStatus: offlinePaymentStatusSchema,
    createdAt: utcDateTimeSchema,
    updatedAt: utcDateTimeSchema,
  })
  .strict();
export type DirectBooking = z.infer<typeof directBookingSchema>;

export const paginatedDirectBookingsSchema = z
  .object({
    items: z.array(directBookingSchema),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  })
  .strict();
export type PaginatedDirectBookings = z.infer<typeof paginatedDirectBookingsSchema>;

/** `details` of a 409 INVENTORY_CONFLICT: what already has the time, so the dashboard can open it. */
export const directBookingClashSchema = z.object({
  kind: z.enum(["BOOKING", "DIRECT_BOOKING", "CLOSURE", "TOURNAMENT_MATCH"]),
  id: z.string().uuid(),
  startAt: utcDateTimeSchema,
  endAt: utcDateTimeSchema,
});
export type DirectBookingClash = z.infer<typeof directBookingClashSchema>;

export const directBookingWarningSchema = z.enum(["OUTSIDE_OPERATING_HOURS", "INSIDE_BUFFER"]);
export type DirectBookingWarning = z.infer<typeof directBookingWarningSchema>;

/** `details` of a 422 CONDITIONS_VIOLATION that `acceptWarnings` gets past. */
export const directBookingWarningsSchema = z.object({
  warnings: z.array(directBookingWarningSchema).min(1),
});
export type DirectBookingWarnings = z.infer<typeof directBookingWarningsSchema>;
