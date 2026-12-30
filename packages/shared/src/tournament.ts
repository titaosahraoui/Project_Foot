import { z } from "zod";
import { BOOKING_MESSAGE_MAX_LENGTH } from "./booking";
import { citySchema } from "./city";
import {
  directBookingClashSchema,
  directBookingWarningSchema,
  isOnHalfHour,
  priceAmountMinorSchema,
} from "./direct-booking";
import { currencyCodeSchema, daySchema, matchFormatSchema, utcDateTimeSchema } from "./domain";
import { gameOptionDurationSchema } from "./game-option";

/** Entries close at least this long before the first match. */
export const TOURNAMENT_ENTRIES_CLOSE_HOURS = 48;
/** The most days and Pitches a Host can offer for the proposed schedule. */
export const TOURNAMENT_MAX_DAYS = 62;
export const TOURNAMENT_MAX_PITCHES = 10;

export const tournamentPlacesSchema = z.union([z.literal(8), z.literal(16)]);
export type TournamentPlaces = z.infer<typeof tournamentPlacesSchema>;

/** Groups of 4, then a knockout. */
export const TOURNAMENT_MATCH_COUNT: Readonly<Record<TournamentPlaces, number>> = { 8: 15, 16: 31 };

export const tournamentStatusSchema = z.enum(["OPEN", "CANCELLED"]);
export type TournamentStatus = z.infer<typeof tournamentStatusSchema>;

/** In the order they are played. */
export const tournamentStageSchema = z.enum(["GROUP", "QUARTER_FINAL", "SEMI_FINAL", "FINAL"]);
export type TournamentStage = z.infer<typeof tournamentStageSchema>;

const scheduleTermsSchema = z.object({
  places: tournamentPlacesSchema,
  durationMinutes: gameOptionDurationSchema,
  closesAt: utcDateTimeSchema,
});

const minuteOfDaySchema = z.number().int().min(0).max(1439).multipleOf(30);

/** Where and when the Host can have matches. FootConnect answers with a time for each of them. */
export const proposeTournamentScheduleSchema = scheduleTermsSchema
  .extend({
    pitchIds: z.array(z.string().uuid()).min(1).max(TOURNAMENT_MAX_PITCHES),
    days: z.array(daySchema).min(1).max(TOURNAMENT_MAX_DAYS),
    /** In Algiers, from midnight. An end at or before the start is on the next day. */
    startMinute: minuteOfDaySchema,
    endMinute: minuteOfDaySchema,
  })
  .strict();
export type ProposeTournamentScheduleInput = z.infer<typeof proposeTournamentScheduleSchema>;

const scheduleSchema = scheduleTermsSchema.extend({
  matches: z.array(
    z
      .object({
        number: z.number().int().min(1),
        pitchId: z.string().uuid(),
        startAt: utcDateTimeSchema.refine(isOnHalfHour, {
          message: "A match starts on the half-hour",
        }),
      })
      .strict(),
  ),
});

const hasEveryMatchOnce = ({ places, matches }: z.infer<typeof scheduleSchema>) => {
  const count = TOURNAMENT_MATCH_COUNT[places];
  const numbers = new Set(matches.map((match) => match.number));
  return matches.length === count && numbers.size === count && Math.max(...numbers) === count;
};
const EVERY_MATCH_ONCE = { message: "Give every match one time", path: ["matches"] };

/** The Host's own times, checked before publishing. */
export const checkTournamentScheduleSchema = scheduleSchema
  .strict()
  .refine(hasEveryMatchOnce, EVERY_MATCH_ONCE);
export type CheckTournamentScheduleInput = z.infer<typeof checkTournamentScheduleSchema>;

export const publishTournamentSchema = scheduleSchema
  .extend({
    name: z.string().trim().min(3).max(80),
    format: matchFormatSchema,
    entryFeeAmountMinor: priceAmountMinorSchema,
    prize: z.string().trim().min(1).max(BOOKING_MESSAGE_MAX_LENGTH),
    note: z.string().trim().max(BOOKING_MESSAGE_MAX_LENGTH).optional(),
    /** The Host has seen the warnings and goes ahead. */
    acceptWarnings: z.boolean().default(false),
  })
  .strict()
  .refine(hasEveryMatchOnce, EVERY_MATCH_ONCE);
export type PublishTournamentInput = z.input<typeof publishTournamentSchema>;
export type PublishTournamentPayload = z.output<typeof publishTournamentSchema>;

export const cancelTournamentSchema = z
  .object({ reason: z.string().trim().min(1, "Give a reason").max(BOOKING_MESSAGE_MAX_LENGTH) })
  .strict();
export type CancelTournamentInput = z.infer<typeof cancelTournamentSchema>;

const plannedMatchSchema = z.object({
  number: z.number().int().min(1),
  stage: tournamentStageSchema,
  /** A to D, for a group match. */
  group: z.string().nullable(),
  /**
   * Where each Team comes from. In a group match, "A1" is the first place of group A. After the
   * groups, "A1" is the Team that finishes first in group A, and "W13" the winner of match 13.
   */
  home: z.string(),
  away: z.string(),
  pitchId: z.string().uuid(),
  startAt: utcDateTimeSchema,
  endAt: utcDateTimeSchema,
});

export const tournamentWarningSchema = z.enum([
  ...directBookingWarningSchema.options,
  "ACROSS_MIDNIGHT",
]);
export type TournamentWarning = z.infer<typeof tournamentWarningSchema>;

/**
 * Every match with what stands in its way. It is also the `details` when publishing is refused:
 * 409 INVENTORY_CONFLICT for a clash, 422 CONDITIONS_VIOLATION for a warning the Host hasn't accepted.
 */
export const tournamentScheduleSchema = z.object({
  matches: z.array(
    plannedMatchSchema.extend({
      clashes: z.array(directBookingClashSchema),
      warnings: z.array(tournamentWarningSchema),
    }),
  ),
});
export type TournamentSchedule = z.infer<typeof tournamentScheduleSchema>;

export const tournamentSchema = z
  .object({
    id: z.string().uuid(),
    hostId: z.string().uuid(),
    pitchOwnerId: z.string().uuid(),
    city: citySchema,
    name: z.string(),
    format: matchFormatSchema,
    durationMinutes: z.number().int().positive(),
    places: tournamentPlacesSchema,
    entryFeeAmountMinor: z.number().int().nonnegative(),
    currency: currencyCodeSchema,
    prize: z.string(),
    note: z.string().nullable(),
    closesAt: utcDateTimeSchema,
    status: tournamentStatusSchema,
    cancelledAt: utcDateTimeSchema.nullable(),
    cancellationReason: z.string().nullable(),
    createdAt: utcDateTimeSchema,
    updatedAt: utcDateTimeSchema,
    matches: z.array(plannedMatchSchema.extend({ id: z.string().uuid() }).strict()),
  })
  .strict();
export type Tournament = z.infer<typeof tournamentSchema>;
