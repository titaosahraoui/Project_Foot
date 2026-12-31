import type { CheckTournamentScheduleInput, CheckWeeklyBookingInput, InsightsQuery } from "@footconnect/shared";
import type { DisputeStatusFilter } from "./adminDisputes";

/**
 * Every TanStack Query key in the app comes from here: queries, invalidations and route loaders
 * alike. Never write a key inline, so one resource always has one key (the dashboard this app
 * replaced split the Pitch cache across two). Add a domain's keys with the slice that first queries it.
 */
export const queryKeys = {
  /** `GET /health`: the API status line on the sign-in screen. */
  health: () => ["health"] as const,
  /** The signed-in viewer's action queue: the Requests badge, and Today's Needs Action strip. */
  viewerActionQueue: () => ["viewer-action-queue"] as const,
  /** The signed-in owner's newest notifications, read for the Windows alerts. */
  ownerNotifications: () => ["owner-notifications"] as const,
  /**
   * The signed-in owner's Pitches (`getMyPitches`). One key for Today, the Schedule and the Pitches
   * list, so renaming a Pitch refreshes every screen (the dashboard this app replaced split it in two).
   */
  myPitches: () => ["my-pitches"] as const,
  /** One Pitch with its Operating Hours and Closures (`getPitch`). */
  pitch: (pitchId: string | null | undefined) => ["pitch", pitchId] as const,
  /** A Pitch's Game Options, active and inactive (`getPitchGameOptions`). */
  pitchGameOptions: (pitchId: string | null | undefined) => ["pitch-game-options", pitchId] as const,
  /** A Pitch's Operating Hours rules (`getPitchAvailabilityRules`). */
  operatingHours: (pitchId: string | null | undefined) => ["availability-rules", pitchId] as const,
  /** Prefix of every owner Booking list: invalidating it refreshes the Requests queue and more. */
  ownerBookingsAll: () => ["owner-bookings"] as const,
  /** One owner Booking list, filtered (Requests asks for `PENDING_OWNER_CONFIRMATION`). */
  ownerBookings: (filter: { status: string }) => ["owner-bookings", filter.status] as const,
  /** Today's Bookings for one Pitch (or all) between two instants. */
  ownerTodayBookings: (pitchId: string | null, from: string, to: string) =>
    ["owner-today-bookings", pitchId, from, to] as const,
  ownerTodayBookingsAll: () => ["owner-today-bookings"] as const,
  /** A Pitch's week of Bookings on the Schedule. */
  ownerScheduleBookings: (pitchId: string | null, from: string, to: string) =>
    ["owner-schedule-bookings", pitchId, from, to] as const,
  ownerScheduleBookingsAll: () => ["owner-schedule-bookings"] as const,
  /** Prefix of every Direct Booking query, lists and details. */
  directBookingsAll: () => ["direct-bookings"] as const,
  /** The Direct Bookings on one Pitch (or all) between two instants, for Today and the Schedule. */
  directBookings: (pitchId: string | null, from: string, to: string) =>
    ["direct-bookings", "list", pitchId, from, to] as const,
  /** One Direct Booking (`getDirectBooking`). */
  directBooking: (id: string) => ["direct-bookings", "detail", id] as const,
  /** One Weekly Booking (`getWeeklyBooking`). Its dates are Direct Bookings, so its keys share their prefix. */
  weeklyBooking: (id: string | null) => ["direct-bookings", "weekly", id] as const,
  /** The Weekly Bookings with three dates or fewer left, for Today. */
  endingWeeklyBookings: () => ["direct-bookings", "weekly-ending"] as const,
  /** Every date of a new or extended Weekly Booking, checked before saving. Holds no customer details. */
  weeklyBookingCheck: (target: CheckWeeklyBookingInput | { id: string; endDay: string } | null) =>
    ["direct-bookings", "weekly-check", target] as const,
  /** Prefix of every Insights query: the numbers are worked out from the Bookings, so they change with them. */
  insightsAll: () => ["insights"] as const,
  /** What the owner's Pitches (or one) brought in between two days (`getInsights`). */
  insights: (query: InsightsQuery) => ["insights", query] as const,
  /** The Bookings behind the Unpaid number of the same period and Pitch (`getInsightsBookings`). */
  insightsUnpaid: (query: InsightsQuery) => ["insights", "unpaid", query] as const,
  /** Prefix of every tournament query, lists and details. */
  tournamentsAll: () => ["tournaments"] as const,
  /** The tournaments on the owner's Pitches (`listHostedTournaments`). */
  hostedTournaments: () => ["tournaments", "hosted"] as const,
  /** The Players' proposals that wait for an answer, the owner's or the Host's (`listTournamentProposals`). */
  tournamentProposals: () => ["tournaments", "proposals"] as const,
  /** One proposal, to make an offer for (`getTournamentProposal`). */
  tournamentProposal: (id: string) => ["tournaments", "proposal", id] as const,
  /** Those with something for Needs your action: Teams to answer, a draw to make, scores to enter. */
  tournamentsToAnswer: () => ["tournaments", "to-answer"] as const,
  /** One tournament with its matches (`getTournament`). */
  tournament: (id: string) => ["tournaments", "detail", id] as const,
  /** The Teams of one tournament (`listTournamentEntries`). */
  tournamentEntries: (id: string) => ["tournaments", "entries", id] as const,
  /** The tournament matches on the owner's Pitches between two instants, for Today and the Schedule. */
  tournamentMatches: (from: string, to: string) => ["tournaments", "matches", from, to] as const,
  /** The times of a tournament that isn't published yet, checked against the calendar. */
  tournamentScheduleCheck: (input: CheckTournamentScheduleInput | null) => ["tournament-schedule-check", input] as const,
  /** One Booking with its detail, as the Booking modal reads it. */
  bookingDetail: (bookingId: string | null | undefined) => ["booking-detail", bookingId] as const,
  /** One match fixture (`getMatch`). */
  match: (matchId: string | null | undefined) => ["match", matchId] as const,
  /** A match's lineup snapshots for both Teams (`getMatchLineups`). */
  matchLineups: (matchId: string | null | undefined) => ["match-lineups", matchId] as const,
  /** A Team's Elo history, first 50 entries (`getTeamRatingHistory`). */
  teamRatingHistory: (teamId: string | null | undefined) => ["team-rating-history", teamId] as const,
  /** Who submitted a score for a match and what the consensus says. */
  matchResultStatus: (matchId: string | null | undefined) => ["match-result-status", matchId] as const,
  /** A Team's reliability summary. */
  teamReliability: (teamId: string | null | undefined) => ["team-reliability", teamId] as const,
  /** Every Pitch Owner account for the Admin's Pitch Owners screen (`listPitchOwners`). */
  adminPitchOwners: () => ["admin-pitch-owners"] as const,
  /** Prefix of every Admin Booking outcome dispute query, for invalidation across filters. */
  adminDisputesAll: () => ["admin-disputes"] as const,
  /** Admin Booking outcome dispute queue, optionally filtered to OPEN. */
  adminDisputes: (status: DisputeStatusFilter) => ["admin-disputes", status] as const,
  /** Affected Team's reliability counts on the Admin Booking outcome disputes screen. */
  adminTeamReliability: (teamId: string | null | undefined) => ["admin-team-reliability", teamId] as const,
  /** Prefix of every Admin match result dispute query, for invalidation across filters. */
  adminMatchDisputesAll: () => ["admin-match-disputes"] as const,
  /** Admin match result dispute queue, optionally filtered to OPEN. */
  adminMatchDisputes: (status: DisputeStatusFilter) => ["admin-match-disputes", status] as const,
} as const;
