import { z } from "zod";
import { BOOKING_MESSAGE_MAX_LENGTH, teamReliabilitySummarySchema } from "./booking";
import { citySchema } from "./city";
import { priceAmountMinorSchema } from "./direct-booking";
import { currencyCodeSchema, daySchema, matchFormatSchema, utcDateTimeSchema } from "./domain";
import {
  plannedTournamentMatchSchema,
  publishTournamentSchema,
  tournamentReasonSchema,
  TOURNAMENT_MAX_DAYS,
  tournamentPitchSchema,
  tournamentPlacesSchema,
  tournamentScheduleTimesSchema,
  tournamentSchema,
  tournamentStatusSchema,
  type TournamentPlaces,
} from "./tournament";

/** How long the Pitch Owner has to answer a proposal. Then it expires. */
export const TOURNAMENT_PROPOSAL_HOURS = 72;
/** How long the Host has to answer an offer. Then it expires, and its times are free again. */
export const TOURNAMENT_OFFER_HOURS = 48;
/** How far away the first day is, so both can take all of their time and entries still close 48 hours before it. */
export const TOURNAMENT_PROPOSAL_NOTICE_DAYS = 7;
/** The fewest evenings to choose from: no Team plays twice on one, and each knockout round has its own. */
export const TOURNAMENT_MIN_DAYS: Readonly<Record<TournamentPlaces, number>> = { 8: 5, 16: 6 };

const DAY_MS = 24 * 3_600_000;

const proposedDaysSchema = z.object({
  firstDay: daySchema,
  lastDay: daySchema,
  /** The evenings that suit the Host, from 0 for Sunday to 6. */
  weekdays: z
    .array(z.number().int().min(0).max(6))
    .min(1)
    .refine((days) => new Set(days).size === days.length, { message: "Name each evening once" }),
});
export type ProposedDays = z.infer<typeof proposedDaysSchema>;

/** Every day between the first and the last that falls on one of the evenings (YYYY-MM-DD), in order. */
export function proposedTournamentDays({ firstDay, lastDay, weekdays }: ProposedDays): string[] {
  const count = Math.floor((Date.parse(lastDay) - Date.parse(firstDay)) / DAY_MS) + 1;
  return Array.from({ length: Math.max(0, count) }, (_, i) => new Date(Date.parse(firstDay) + i * DAY_MS))
    .filter((day) => weekdays.includes(day.getUTCDay()))
    .map((day) => day.toISOString().slice(0, 10));
}

const termsSchema = proposedDaysSchema.extend({
  name: tournamentSchema.shape.name.trim().min(3).max(80),
  format: matchFormatSchema,
  places: tournamentPlacesSchema,
});

/** A Captain asks the owner of a Pitch to host a tournament there with them. */
export const proposeTournamentSchema = termsSchema
  .extend({
    /** The Team they lead, which the Pitch Owner sees beside their name. */
    teamId: z.string().uuid(),
    pitchId: z.string().uuid(),
    message: z.string().trim().max(BOOKING_MESSAGE_MAX_LENGTH).optional(),
  })
  .strict()
  .refine(({ firstDay, lastDay }) => Date.parse(lastDay) - Date.parse(firstDay) < TOURNAMENT_MAX_DAYS * DAY_MS, {
    message: `Choose at most ${TOURNAMENT_MAX_DAYS} days`,
    path: ["lastDay"],
  })
  .superRefine(({ places, ...days }, ctx) => {
    const count = proposedTournamentDays(days).length;
    if (count >= TOURNAMENT_MIN_DAYS[places]) return;
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `${places} Teams need at least ${TOURNAMENT_MIN_DAYS[places]} evenings, and there are ${count}`,
      path: ["weekdays"],
    });
  });
export type ProposeTournamentInput = z.infer<typeof proposeTournamentSchema>;

export const declineTournamentProposalSchema = z.object({ reason: tournamentReasonSchema }).strict();
export type DeclineTournamentProposalInput = z.infer<typeof declineTournamentProposalSchema>;

/** The whole schedule and one Price for it. It is refused like publishing, with the same `details`. */
export const offerTournamentSchema = tournamentScheduleTimesSchema
  .extend({
    /** What the Host pays the Pitch Owner, whatever Teams enter. */
    priceAmountMinor: priceAmountMinorSchema,
    /** The Pitch Owner has seen the warnings and goes ahead. */
    acceptWarnings: z.boolean().default(false),
  })
  .strict();
export type OfferTournamentInput = z.input<typeof offerTournamentSchema>;
export type OfferTournamentPayload = z.output<typeof offerTournamentSchema>;

/**
 * What the Host was looking at: the `respondBy` on screen. Another offer has another one, and maybe
 * another Price, so none is ever answered unseen.
 */
const seenSchema = z.object({ respondBy: utcDateTimeSchema });

/** The Host refuses the offer, or takes the proposal back before there is one. */
export const refuseTournamentProposalSchema = seenSchema.strict();
export type RefuseTournamentProposalInput = z.infer<typeof refuseTournamentProposalSchema>;

/** The Host takes the offer and opens entries. */
export const confirmTournamentOfferSchema = seenSchema
  .merge(publishTournamentSchema.innerType().pick({ entryFeeAmountMinor: true, prize: true, note: true, closesAt: true }))
  .strict();
export type ConfirmTournamentOfferInput = z.infer<typeof confirmTournamentOfferSchema>;

/**
 * PROPOSED waits for the Pitch Owner and OFFERED for the Host. DECLINED is by the Pitch Owner, and
 * REFUSED by the Host, who can also take a proposal back. CONFIRMED is a tournament, with the same id.
 */
export const tournamentProposalStatusSchema = z.enum([
  "PROPOSED",
  "OFFERED",
  "DECLINED",
  "REFUSED",
  "EXPIRED",
  "CONFIRMED",
]);
export type TournamentProposalStatus = z.infer<typeof tournamentProposalStatusSchema>;

/** For the Player who proposed it and the Pitch Owner, and nobody else. */
export const tournamentProposalSchema = termsSchema
  .extend({
    id: z.string().uuid(),
    hostId: z.string().uuid(),
    pitchOwnerId: z.string().uuid(),
    name: z.string(),
    city: citySchema,
    status: tournamentProposalStatusSchema,
    /** Until when the Pitch Owner, or then the Host, can answer. Null once nobody has to. */
    respondBy: utcDateTimeSchema.nullable(),
    host: z.object({ displayName: z.string() }).strict(),
    team: z
      .object({
        id: z.string().uuid(),
        name: z.string(),
        logoUrl: z.string().nullable(),
        reliability: teamReliabilitySummarySchema,
      })
      .strict(),
    /** The one the Host asked for. */
    pitch: tournamentPitchSchema,
    message: z.string().nullable(),
    declineReason: z.string().nullable(),
    /** Only while it is OFFERED: its times are held until the Host has answered. */
    offer: z
      .object({
        durationMinutes: z.number().int().positive(),
        priceAmountMinor: z.number().int().nonnegative(),
        currency: currencyCodeSchema,
        matches: z.array(plannedTournamentMatchSchema),
        /** Where its matches are played. */
        pitches: z.array(tournamentPitchSchema),
      })
      .strict()
      .nullable(),
    createdAt: utcDateTimeSchema,
  })
  .strict();
export type TournamentProposal = z.infer<typeof tournamentProposalSchema>;

/** Whether a Player can propose a tournament now. */
export const tournamentHostingSchema = z
  .object({
    /** The Teams they can propose one with: those they lead that have a Verified Result. */
    teams: z.array(z.object({ id: z.string().uuid(), name: z.string() }).strict()),
    /** Why they can't, or null. */
    refusal: z.enum(["ALREADY_HOSTING", "NOT_A_CAPTAIN", "NO_VERIFIED_RESULT"]).nullable(),
    /** The one tournament they host, from the proposal until its last match. */
    current: z
      .object({
        id: z.string().uuid(),
        name: z.string(),
        status: z.union([tournamentProposalStatusSchema.extract(["PROPOSED", "OFFERED"]), tournamentStatusSchema]),
        respondBy: utcDateTimeSchema.nullable(),
      })
      .strict()
      .nullable(),
  })
  .strict();
export type TournamentHosting = z.infer<typeof tournamentHostingSchema>;
