import { z } from "zod";
import { offlinePaymentStatusSchema } from "./booking";
import { paginationQuerySchema } from "./common";
import { currencyCodeSchema, daySchema, matchFormatSchema, utcDateTimeSchema } from "./domain";

/** Longest period Insights covers, so three whole months always fit. */
export const INSIGHTS_MAX_DAYS = 100;

const DAY_MS = 24 * 60 * 60 * 1000;

const amountMinorSchema = z.number().int().nonnegative().safe();
const countSchema = z.number().int().nonnegative();

const periodShape = {
  startDay: daySchema,
  /** The last day of the period, included. */
  endDay: daySchema,
  pitchId: z.string().uuid().optional(),
};
function isPeriod({ startDay, endDay }: { startDay: string; endDay: string }): boolean {
  const days = (Date.parse(endDay) - Date.parse(startDay)) / DAY_MS + 1;
  return days >= 1 && days <= INSIGHTS_MAX_DAYS;
}
const PERIOD_MESSAGE = {
  message: `endDay can't be before startDay, and a period has at most ${INSIGHTS_MAX_DAYS} days`,
  path: ["endDay"],
};

export const insightsQuerySchema = z.object(periodShape).strict().refine(isPeriod, PERIOD_MESSAGE);
export type InsightsQuery = z.infer<typeof insightsQuerySchema>;

export const insightsBookingsQuerySchema = paginationQuerySchema
  .extend({
    ...periodShape,
    /** Only the ones behind the Unpaid number: not paid, and over. */
    unpaid: z.union([z.boolean(), z.enum(["true", "false"]).transform((v) => v === "true")]).optional(),
  })
  .strict()
  .refine(isPeriod, PERIOD_MESSAGE);
export type InsightsBookingsInput = z.input<typeof insightsBookingsQuerySchema>;
export type InsightsBookingsQuery = z.output<typeof insightsBookingsQuerySchema>;

/** Booked time against open time, once it has passed. Null percent: there was no open time. */
const occupancySchema = z.object({
  percent: z.number().int().min(0).max(100).nullable(),
  bookedMinutes: countSchema,
  openMinutes: countSchema,
});

/** One hour of the week in Algiers. An hour that is never open has no cell. */
export const insightsHourSchema = occupancySchema
  .extend({
    /** 0 is Sunday. */
    dayOfWeek: z.number().int().min(0).max(6),
    hour: z.number().int().min(0).max(23),
  })
  .strict();
export type InsightsHour = z.infer<typeof insightsHourSchema>;

export const insightsSchema = z
  .object({
    startDay: daySchema,
    endDay: daySchema,
    currency: currencyCodeSchema,
    money: z
      .object({
        takenAmountMinor: amountMinorSchema,
        /** Of Bookings that have ended. */
        unpaidAmountMinor: amountMinorSchema,
        unpaidCount: countSchema,
        waivedAmountMinor: amountMinorSchema,
        /** Unpaid, of Bookings that haven't ended. */
        stillToComeAmountMinor: amountMinorSchema,
      })
      .strict(),
    /**
     * Of the tournaments whose first match is in the period: the Entry Fees of the Pitch Owner's
     * own, and the Price of those a Player hosts. They aren't in `money`. Null for one Pitch: both
     * are for the whole tournament, which can be on several.
     */
    tournaments: z
      .object({
        /** Marked as paid, also an Entry Fee of a Team that has left since. */
        takenAmountMinor: amountMinorSchema,
        /** The Entry Fees of the Teams that are in, unless it's cancelled, and every Price that isn't waived. */
        unpaidAmountMinor: amountMinorSchema,
        unpaidCount: countSchema,
      })
      .strict()
      .nullable(),
    bookings: z.object({ total: countSchema, footConnect: countSchema, direct: countSchema }).strict(),
    occupancy: occupancySchema.strict(),
    hours: z.array(insightsHourSchema),
    /** Of Bookings asked for in the app, by the day they would start. */
    requests: z
      .object({
        received: countSchema,
        confirmed: countSchema,
        declined: countSchema,
        expired: countSchema,
        expiredAmountMinor: amountMinorSchema,
        cancelledBeforeAnswer: countSchema,
        /** Null when none was answered. */
        medianAnswerMinutes: countSchema.nullable(),
      })
      .strict(),
    /**
     * The change from the period before, over as many days as have come. Null when that one had no
     * Bookings. A number is null when there's nothing to compare it with.
     */
    comparison: z
      .object({
        startDay: daySchema,
        endDay: daySchema,
        takenPercent: z.number().int().nullable(),
        bookingsPercent: z.number().int().nullable(),
        occupancyPoints: z.number().int().nullable(),
      })
      .strict()
      .nullable(),
  })
  .strict();
export type Insights = z.infer<typeof insightsSchema>;

/** A Booking or Direct Booking behind the numbers. Never a customer's phone number. */
export const insightsBookingSchema = z
  .object({
    id: z.string().uuid(),
    source: z.enum(["FOOTCONNECT", "DIRECT"]),
    pitchId: z.string().uuid(),
    pitchName: z.string(),
    startAt: utcDateTimeSchema,
    endAt: utcDateTimeSchema,
    format: matchFormatSchema.nullable(),
    /** The challenger, then the opponent. Null for a Direct Booking. */
    teamNames: z.tuple([z.string(), z.string()]).nullable(),
    /** Null for a Booking from the app, and once erased. */
    customerName: z.string().nullable(),
    priceAmountMinor: amountMinorSchema,
    currency: currencyCodeSchema,
    paymentStatus: offlinePaymentStatusSchema,
    status: z.enum(["CONFIRMED", "BOOKED", "DID_NOT_COME"]),
    /** Its time has ended, so a price not paid is Unpaid, and no longer Still to come. */
    isOver: z.boolean(),
  })
  .strict();
export type InsightsBooking = z.infer<typeof insightsBookingSchema>;

export const paginatedInsightsBookingsSchema = z
  .object({
    items: z.array(insightsBookingSchema),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: countSchema,
  })
  .strict();
export type PaginatedInsightsBookings = z.infer<typeof paginatedInsightsBookingsSchema>;
