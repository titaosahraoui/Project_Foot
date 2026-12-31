import { z } from "zod";
import {
  BOOKING_MESSAGE_MAX_LENGTH,
  offlinePaymentStatusSchema,
  teamReliabilitySummarySchema,
} from "./booking";
import { citySchema } from "./city";
import {
  directBookingClashSchema,
  directBookingWarningSchema,
  isOnHalfHour,
  priceAmountMinorSchema,
} from "./direct-booking";
import { divisionLevelSchema } from "./division";
import {
  currencyCodeSchema,
  daySchema,
  matchFormatSchema,
  tournamentStageSchema,
  utcDateTimeSchema,
  type TournamentStage,
} from "./domain";
import { gameOptionDurationSchema } from "./game-option";
import { matchScoreSchema, shootoutSchema } from "./match";

/** How long each Captain has to dispute the Pitch Owner's score of a tournament match. */
export const TOURNAMENT_DISPUTE_HOURS = 24;
/** Entries close at least this long before the first match. */
export const TOURNAMENT_ENTRIES_CLOSE_HOURS = 48;
/** How long the Host has to make the draw once entries have closed. Then FootConnect makes it. */
export const TOURNAMENT_DRAW_HOURS = 12;
/** How long the Pitch Owner has to enter a score. Then the two Captains are asked for it. */
export const TOURNAMENT_SCORE_HOURS = 12;
/** How long the two Captains have to agree on a score, once asked. Then an Admin decides. */
export const TOURNAMENT_CAPTAINS_SCORE_HOURS = 12;
/** Missing a match moved with less notice than this doesn't count for reliability. */
export const TOURNAMENT_MOVE_NOTICE_HOURS = 24;
/** A match that starts after midnight and before this minute counts with the evening before. */
export const TOURNAMENT_DAY_STARTS_AT_MINUTE = 6 * 60;
/** The most days and Pitches a Host can offer for the proposed schedule. */
export const TOURNAMENT_MAX_DAYS = 62;
export const TOURNAMENT_MAX_PITCHES = 10;

export const tournamentPlacesSchema = z.union([z.literal(8), z.literal(16)]);
export type TournamentPlaces = z.infer<typeof tournamentPlacesSchema>;

/** Groups of 4, then a knockout. */
export const TOURNAMENT_MATCH_COUNT: Readonly<Record<TournamentPlaces, number>> = { 8: 15, 16: 31 };

/** The fewest Teams there can be a draw with. */
export const TOURNAMENT_MIN_TEAMS: Readonly<Record<TournamentPlaces, number>> = { 8: 6, 16: 12 };

export const tournamentStatusSchema = z.enum(["OPEN", "DRAWN", "CANCELLED"]);
export type TournamentStatus = z.infer<typeof tournamentStatusSchema>;

const KNOCKOUT_STAGE_NAMES: Readonly<Record<Exclude<TournamentStage, "GROUP">, string>> = {
  QUARTER_FINAL: "Quarter-final",
  SEMI_FINAL: "Semi-final",
  FINAL: "Final",
};

/** "Group A", "Semi-final". */
export const tournamentStageName = ({ stage, group }: { stage: TournamentStage; group: string | null }): string =>
  stage === "GROUP" ? `Group ${group}` : KNOCKOUT_STAGE_NAMES[stage];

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

const matchTimeSchema = z.object({
  pitchId: z.string().uuid(),
  startAt: utcDateTimeSchema.refine(isOnHalfHour, { message: "A match starts on the half-hour" }),
});

const scheduleSchema = scheduleTermsSchema.extend({
  matches: z.array(matchTimeSchema.extend({ number: z.number().int().min(1) }).strict()),
});
/** A match length, and a time and a Pitch for every match. */
export const tournamentScheduleTimesSchema = scheduleSchema.pick({ durationMinutes: true, matches: true });

export const hasEveryMatchOnce = ({ places, matches }: Pick<z.infer<typeof scheduleSchema>, "places" | "matches">) => {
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

const detailsSchema = z.object({
  name: z.string().trim().min(3).max(80),
  format: matchFormatSchema,
  entryFeeAmountMinor: priceAmountMinorSchema,
  prize: z.string().trim().min(1).max(BOOKING_MESSAGE_MAX_LENGTH),
  note: z.string().trim().max(BOOKING_MESSAGE_MAX_LENGTH).optional(),
});

export const publishTournamentSchema = scheduleSchema
  .merge(detailsSchema)
  .extend({
    /** The Host has seen the warnings and goes ahead. */
    acceptWarnings: z.boolean().default(false),
  })
  .strict()
  .refine(hasEveryMatchOnce, EVERY_MATCH_ONCE);
export type PublishTournamentInput = z.input<typeof publishTournamentSchema>;
export type PublishTournamentPayload = z.output<typeof publishTournamentSchema>;

/**
 * What isn't sent stays as it is. The Format, Entry Fee and prize are locked once a Team has been
 * accepted or has paid. The match length and the number of places never change, because the times
 * depend on them: cancel, and publish another.
 */
export const updateTournamentSchema = detailsSchema
  .extend({ note: detailsSchema.shape.note.unwrap().nullable(), closesAt: utcDateTimeSchema })
  .partial()
  .strict();
export type UpdateTournamentInput = z.infer<typeof updateTournamentSchema>;

export const tournamentReasonSchema = z.string().trim().min(1, "Give a reason").max(BOOKING_MESSAGE_MAX_LENGTH);

export const cancelTournamentSchema = z.object({ reason: tournamentReasonSchema }).strict();
export type CancelTournamentInput = z.infer<typeof cancelTournamentSchema>;

/** Another time for one match, until it kicks off. It is refused like publishing, with the same `details`. */
export const moveTournamentMatchSchema = matchTimeSchema
  .extend({
    reason: tournamentReasonSchema,
    /** The Host has seen the warnings and goes ahead. */
    acceptWarnings: z.boolean().default(false),
  })
  .strict();
export type MoveTournamentMatchInput = z.input<typeof moveTournamentMatchSchema>;
export type MoveTournamentMatchPayload = z.output<typeof moveTournamentMatchSchema>;

/** The Teams that didn't come to a match: one of them, or both. */
export const reportTournamentNoShowSchema = z
  .object({
    teamIds: z
      .array(z.string().uuid())
      .min(1)
      .max(2)
      .refine((ids) => new Set(ids).size === ids.length, { message: "Name each Team once" }),
  })
  .strict();
export type ReportTournamentNoShowInput = z.infer<typeof reportTournamentNoShowSchema>;

export const plannedTournamentMatchSchema = z.object({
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
    plannedTournamentMatchSchema.extend({
      clashes: z.array(directBookingClashSchema),
      warnings: z.array(tournamentWarningSchema),
    }),
  ),
});
export type TournamentSchedule = z.infer<typeof tournamentScheduleSchema>;

export const tournamentPitchSchema = z
  .object({ id: z.string().uuid(), name: z.string(), address: z.string() })
  .strict();
export type TournamentPitch = z.infer<typeof tournamentPitchSchema>;

export const tournamentTeamSchema = z
  .object({ id: z.string().uuid(), name: z.string(), logoUrl: z.string().nullable() })
  .strict();
export type TournamentTeam = z.infer<typeof tournamentTeamSchema>;

export const tournamentMatchSchema = plannedTournamentMatchSchema
  .extend({
    id: z.string().uuid(),
    /** Null until the Draw, or until the round before has decided it. */
    homeTeam: tournamentTeamSchema.nullable(),
    awayTeam: tournamentTeamSchema.nullable(),
    /** Null until both Teams are known, and again once the match is cancelled. */
    bookingId: z.string().uuid().nullable(),
    matchId: z.string().uuid().nullable(),
    /** The match or its Booking has this time on the Pitch. False when nobody will play it, and once it has lost its time. */
    hasTime: z.boolean(),
    /** Until it kicks off, or gets a score when its Teams were only known after that. */
    canMove: z.boolean(),
    /** What counts for the tournament. It can still be disputed until it's the Verified Result. */
    score: z
      .object({
        homeScore: matchScoreSchema,
        awayScore: matchScoreSchema,
        shootout: shootoutSchema.nullable(),
        /** Awarded 3-0 without being played. Level when neither Team came, and then both lose. */
        walkover: z.boolean(),
      })
      .strict()
      .nullable(),
    /**
     * Who gives the score, once the match has ended, and until when. The Pitch Owner still can while
     * the Captains are asked. Null once it has a score, and without a Booking.
     */
    missingScore: z
      .object({ from: z.enum(["PITCH_OWNER", "CAPTAINS", "ADMIN"]), by: utcDateTimeSchema.nullable() })
      .strict()
      .nullable(),
  })
  .strict();
export type TournamentMatch = z.infer<typeof tournamentMatchSchema>;

/** One Team's row in its group's table. The first two go through. */
export const tournamentStandingSchema = z
  .object({
    team: tournamentTeamSchema,
    played: z.number().int().nonnegative(),
    won: z.number().int().nonnegative(),
    drawn: z.number().int().nonnegative(),
    lost: z.number().int().nonnegative(),
    goalsFor: z.number().int().nonnegative(),
    goalsAgainst: z.number().int().nonnegative(),
    points: z.number().int().nonnegative(),
    /** Nothing else could separate it from another Team, so FootConnect drew lots. */
    byLot: z.boolean(),
  })
  .strict();
export type TournamentStanding = z.infer<typeof tournamentStandingSchema>;

/** What a Player who hosts pays the Pitch Owner for the Pitches, whatever Teams enter (Spec 27). */
export const tournamentPriceSchema = z
  .object({ amountMinor: z.number().int().nonnegative(), paymentStatus: offlinePaymentStatusSchema })
  .strict();
export type TournamentPrice = z.infer<typeof tournamentPriceSchema>;

export const updateTournamentPricePaymentSchema = z
  .object({ paymentStatus: offlinePaymentStatusSchema })
  .strict();
export type UpdateTournamentPricePaymentInput = z.infer<typeof updateTournamentPricePaymentSchema>;

export const tournamentSchema = z
  .object({
    id: z.string().uuid(),
    hostId: z.string().uuid(),
    pitchOwnerId: z.string().uuid(),
    /** Who collects the Entry Fee and gives the prize. */
    host: z.object({ displayName: z.string() }).strict(),
    /** Null when the Pitch Owner is the Host from the start, and for everyone but the Host and the Pitch Owner. */
    price: tournamentPriceSchema.nullable(),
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
    /** After the draw, `matches` no longer has those of the empty places. */
    drawnAt: utcDateTimeSchema.nullable(),
    createdAt: utcDateTimeSchema,
    updatedAt: utcDateTimeSchema,
    matches: z.array(tournamentMatchSchema),
    /** Each group's table in order, A first. Empty until the Draw. */
    groups: z.array(
      z.object({ group: z.string(), standings: z.array(tournamentStandingSchema) }).strict(),
    ),
    /** Who won the final. */
    winner: tournamentTeamSchema.nullable(),
  })
  .strict();
export type Tournament = z.infer<typeof tournamentSchema>;

/** A tournament in the list of its Pitch Owner, with what there is to follow. */
export const hostedTournamentSchema = tournamentSchema
  .pick({
    id: true,
    hostId: true,
    pitchOwnerId: true,
    name: true,
    format: true,
    durationMinutes: true,
    places: true,
    entryFeeAmountMinor: true,
    closesAt: true,
    status: true,
  })
  .extend({
    /** The first kick-off, and the end of the last match. */
    startAt: utcDateTimeSchema,
    endAt: utcDateTimeSchema,
    host: tournamentSchema.shape.host,
    price: tournamentSchema.shape.price,
    /** Teams waiting for the Host's answer, and Teams accepted. */
    waiting: z.number().int().nonnegative(),
    accepted: z.number().int().nonnegative(),
    /** Entry Fees marked as paid, also by a Team that has withdrawn since. */
    paid: z.number().int().nonnegative(),
    /** Matches that have ended without a score, which the Pitch Owner can still enter. */
    scoresToEnter: z.number().int().nonnegative(),
  })
  .strict();
export type HostedTournament = z.infer<typeof hostedTournamentSchema>;

/** REMOVED is by the Host, and never counts against the Team. */
export const tournamentEntryStateSchema = z.enum([
  "ASKED",
  "ACCEPTED",
  "DECLINED",
  "WITHDRAWN",
  "REMOVED",
]);
export type TournamentEntryState = z.infer<typeof tournamentEntryStateSchema>;

export const askToEnterTournamentSchema = z.object({ teamId: z.string().uuid() }).strict();
export type AskToEnterTournamentInput = z.infer<typeof askToEnterTournamentSchema>;

/** Where the tournament stood when the Captain read what withdrawing costs. The Draw changes that. */
export const withdrawTournamentEntrySchema = z
  .object({ status: tournamentStatusSchema.extract(["OPEN", "DRAWN"]) })
  .strict();
export type WithdrawTournamentEntryInput = z.infer<typeof withdrawTournamentEntrySchema>;

export const removeTournamentEntrySchema = z.object({ reason: tournamentReasonSchema }).strict();
export type RemoveTournamentEntryInput = z.infer<typeof removeTournamentEntrySchema>;

export const updateEntryFeePaymentSchema = z
  .object({ paymentStatus: offlinePaymentStatusSchema })
  .strict();
export type UpdateEntryFeePaymentInput = z.infer<typeof updateEntryFeePaymentSchema>;

/** A Team's Entry, with what helps the Host decide. */
export const tournamentEntrySchema = z
  .object({
    id: z.string().uuid(),
    tournamentId: z.string().uuid(),
    team: z.object({
      id: z.string().uuid(),
      name: z.string(),
      logoUrl: z.string().nullable(),
      /** Null while the Team is Unranked. */
      division: divisionLevelSchema.nullable(),
      /** Now, for the tournament's Format. */
      strength: z.number().int(),
      reliability: teamReliabilitySummarySchema,
    }),
    state: tournamentEntryStateSchema,
    paymentStatus: offlinePaymentStatusSchema,
    askedAt: utcDateTimeSchema,
    /** A to D, and 1 to 4, once drawn. Group A's place 1 plays the matches of "A1". */
    group: z.string().nullable(),
    place: z.number().int().min(1).max(4).nullable(),
  })
  .strict();
export type TournamentEntry = z.infer<typeof tournamentEntrySchema>;

/** What a Team already has on the tournament's days, for its Captain to see before asking. */
export const tournamentEntryCheckSchema = z.object({
  /** The tournament's own matches when this was checked. */
  schedule: z.array(tournamentMatchSchema.pick({ number: true, stage: true, startAt: true, endAt: true })),
  /** Another tournament the Team is in, with dates in common. The Team can't ask while it is. */
  overlapping: tournamentSchema.pick({ id: true, name: true }).nullable(),
  /** Its matches. They don't stop it from asking. */
  matches: z.array(
    z.object({
      id: z.string().uuid(),
      startAt: utcDateTimeSchema,
      endAt: utcDateTimeSchema,
      opponentName: z.string(),
    }),
  ),
});
export type TournamentEntryCheck = z.infer<typeof tournamentEntryCheckSchema>;

/** A tournament in a Player's list. */
export const tournamentSummarySchema = hostedTournamentSchema
  .omit({ pitchOwnerId: true, price: true, waiting: true, paid: true, scoresToEnter: true })
  .extend({
    city: citySchema,
    /** The Entries of the Player's own Teams. */
    entries: z.array(z.object({ teamId: z.string().uuid(), state: tournamentEntryStateSchema }).strict()),
  })
  .strict();
export type TournamentSummary = z.infer<typeof tournamentSummarySchema>;

/** How long a tournament that is over or cancelled stays in the list of its Host and of the Teams that were in it. */
export const TOURNAMENT_KEPT_DAYS = 30;

export const playerTournamentsSchema = z
  .object({
    /** Those the Player hosts, or where one of their Teams is in or waits for an answer: the current ones by first match, then the past ones. */
    yours: z.array(tournamentSummarySchema),
    /** The others open for entries in the Player's cities, by first match. */
    inYourCities: z.array(tournamentSummarySchema),
  })
  .strict();
export type PlayerTournaments = z.infer<typeof playerTournamentsSchema>;

/** The Entry of one of the Player's own Teams. */
export const playerEntrySchema = tournamentEntrySchema
  .pick({ id: true, state: true, paymentStatus: true })
  .extend({
    teamId: z.string().uuid(),
    /** Why the Host removed the Team. */
    removalReason: z.string().nullable(),
    /** False once the Team has no match left to play, and after it has left. */
    canWithdraw: z.boolean(),
  })
  .strict();
export type PlayerEntry = z.infer<typeof playerEntrySchema>;

/** The tournament page of the Player app. */
export const playerTournamentSchema = tournamentSchema
  .extend({
    /** Where its matches are played. */
    pitches: z.array(tournamentPitchSchema),
    /** The Teams accepted, in the order they asked. */
    teams: z.array(tournamentTeamSchema),
    entries: z.array(playerEntrySchema),
  })
  .strict();
export type PlayerTournament = z.infer<typeof playerTournamentSchema>;

export const tournamentsWonQuerySchema = z.object({ teamId: z.string().uuid() }).strict();

/** A tournament a Team has won, for its page. */
export const tournamentWonSchema = tournamentSchema.pick({ id: true, name: true });
export type TournamentWon = z.infer<typeof tournamentWonSchema>;
