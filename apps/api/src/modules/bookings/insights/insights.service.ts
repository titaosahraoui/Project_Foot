import type {
  Insights,
  InsightsBookingsQuery,
  InsightsQuery,
  PaginatedInsightsBookings,
  PitchDetail,
} from "@footconnect/shared";
import { addDays, startOfDay } from "../../../lib/algiers-day";
import { HttpError } from "../../../middleware/error-handler";
import * as pitchesService from "../../pitches/pitches.service";
import * as tournamentsService from "../../tournaments/tournaments.service";
import {
  bookingCountsOf,
  changeBetween,
  countsInInsights,
  isUnpaid,
  moneyOf,
  occupancyOf,
  requestsOf,
} from "./insights-numbers";
import { daysSoFar, periodBefore, type Period } from "./insights-period";
import * as repo from "./insights.repository";

/** The owner's Pitches, or the one asked for. Another owner's looks like one that doesn't exist. */
async function findPitches(ownerId: string, pitchId?: string): Promise<PitchDetail[]> {
  const pitches = await pitchesService.getMyPitchDetails(ownerId);
  if (!pitchId) return pitches;
  const pitch = pitches.find((p) => p.id === pitchId);
  if (!pitch) throw new HttpError(404, "Pitch not found", "NOT_FOUND");
  return [pitch];
}

const timesOf = ({ startDay, endDay }: Period) => ({
  from: startOfDay(startDay),
  to: startOfDay(addDays(endDay, 1)),
});

/** What the numbers are worked out from, for every day in the period. */
async function load(pitches: PitchDetail[], period: Period) {
  const filter = { pitchIds: pitches.map((p) => p.id), ...timesOf(period) };
  const [all, directBookings] = await Promise.all([
    repo.findBookings(filter),
    repo.findDirectBookings(filter),
  ]);
  // Nobody requests or pays a tournament match, but it does take the Pitch (Spec 26).
  const bookings = all.filter((b) => !b.tournamentMatchId);
  return {
    tournamentMatches: all.filter((b) => b.tournamentMatchId).filter(countsInInsights),
    requests: bookings,
    counted: [
      ...bookings.filter(countsInInsights).map((b) => ({ ...b, source: "FOOTCONNECT" as const })),
      ...directBookings.filter(countsInInsights).map((b) => ({ ...b, source: "DIRECT" as const })),
    ],
  };
}
type Loaded = Awaited<ReturnType<typeof load>>;

/** A Booking belongs to the day it starts. */
function startingIn<T extends { startAt: Date }>(bookings: T[], period: Period): T[] {
  const { from, to } = timesOf(period);
  return bookings.filter((b) => b.startAt >= from && b.startAt < to);
}

/** A Pitch that is switched off takes part only in a period when it had Bookings. */
function occupancyIn(pitches: PitchDetail[], { counted, tournamentMatches }: Loaded, period: Period, now: Date) {
  const { from, to } = timesOf(period);
  const taking = [...counted, ...tournamentMatches];
  const used = new Set(startingIn(taking, period).map((b) => b.pitchId));
  return occupancyOf(
    pitches
      .filter((pitch) => pitch.isActive || used.has(pitch.id))
      .map((pitch) => ({
        open: pitchesService.getOpenRanges(pitch.availabilityRules, from, to),
        closures: (pitch.blocks ?? []).map((b) => ({ startAt: new Date(b.startAt), endAt: new Date(b.endAt) })),
        booked: taking.filter((b) => b.pitchId === pitch.id),
      })),
    { from, to },
    now,
  );
}

export async function getInsights(
  ownerId: string,
  { pitchId, startDay, endDay }: InsightsQuery,
  now: Date = new Date(),
): Promise<Insights> {
  const period = { startDay, endDay };
  const soFar = daysSoFar(period, now);
  const before = periodBefore(period, now);
  const pitches = await findPitches(ownerId, pitchId);
  const [loaded, tournaments] = await Promise.all([
    load(pitches, { startDay: before?.startDay ?? startDay, endDay }),
    pitchId ? null : tournamentsService.getEntryFees(ownerId, timesOf(period)),
  ]);

  const compared = (days: Period) => {
    const bookings = startingIn(loaded.counted, days);
    return {
      taken: moneyOf(bookings, now).takenAmountMinor,
      bookings: bookings.length,
      percent: occupancyIn(pitches, loaded, days, now).percent,
    };
  };
  const change = soFar && before && changeBetween(compared(soFar), compared(before));

  const bookings = startingIn(loaded.counted, period);
  const { hours, ...occupancy } = occupancyIn(pitches, loaded, period, now);
  return {
    ...period,
    currency: "DZD",
    money: moneyOf(bookings, now),
    tournaments,
    bookings: bookingCountsOf(bookings),
    occupancy,
    hours,
    requests: requestsOf(startingIn(loaded.requests, period)),
    comparison: change && { ...before, ...change },
  };
}

/** The Bookings behind the numbers, or only those behind Unpaid, in order of time. */
export async function listInsightsBookings(
  ownerId: string,
  { pitchId, startDay, endDay, unpaid, page, pageSize }: InsightsBookingsQuery,
  now: Date = new Date(),
): Promise<PaginatedInsightsBookings> {
  const period = { startDay, endDay };
  const pitches = await findPitches(ownerId, pitchId);
  const all = startingIn((await load(pitches, period)).counted, period)
    .filter((b) => !unpaid || isUnpaid(b, now))
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime() || (a.id < b.id ? -1 : 1));
  const rows = all.slice((page - 1) * pageSize, page * pageSize);

  const idsFrom = (source: "FOOTCONNECT" | "DIRECT") => rows.filter((b) => b.source === source).map((b) => b.id);
  const [teamNames, customerNames] = await Promise.all([
    repo.findTeamNames(idsFrom("FOOTCONNECT")),
    repo.findCustomerNames(idsFrom("DIRECT")),
  ]);
  const pitchNames = new Map(pitches.map((p) => [p.id, p.name]));
  return {
    items: rows.map((b) => ({
      id: b.id,
      source: b.source,
      pitchId: b.pitchId,
      pitchName: pitchNames.get(b.pitchId)!,
      startAt: b.startAt.toISOString(),
      endAt: b.endAt.toISOString(),
      format: b.format,
      teamNames: teamNames.get(b.id) ?? null,
      customerName: customerNames.get(b.id) ?? null,
      priceAmountMinor: b.priceAmountMinor,
      currency: "DZD",
      paymentStatus: b.paymentStatus,
      status: b.status,
      isOver: b.endAt <= now,
    })),
    page,
    pageSize,
    total: all.length,
  };
}
