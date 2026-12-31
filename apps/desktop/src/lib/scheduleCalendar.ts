import type { BookingDetailDto, DirectBooking, PitchAvailabilityRule, PitchDetail } from "@footconnect/shared";
import {
  formatAlgiersTime,
  formatTimeRange,
  utcIsoToAlgiersLocal,
  type WeekDayInfo,
} from "./formatTime";
import type { HostedMatch } from "./tournamentMatches";
import type { HeldMatch } from "./tournamentProposals";

export interface ScheduledClosure {
  id: string;
  startAt: string;
  endAt: string;
  reason?: string | null;
  timeLabel: string;
}

export interface ScheduledBooking {
  id: string;
  startAt: string;
  endAt: string;
  timeRangeLabel: string;
  status: "CONFIRMED" | "PENDING_OWNER_CONFIRMATION";
  paymentStatus: BookingDetailDto["paymentStatus"];
  priceAmountMinor: number;
  currency: string;
  format?: BookingDetailDto["format"];
  durationMinutes?: number | null;
  challengerTeamName: string;
  opponentTeamName: string;
  isPending: boolean;
  isConfirmed: boolean;
  raw: BookingDetailDto;
}

export interface PitchScheduleDay {
  dayOfWeek: number;
  dateStr: string;
  dayLabel: string;
  dateLabel: string;
  fullLabel: string;
  isToday: boolean;
  isOpen: boolean;
  operatingHoursLabel: string;
  operatingRules: PitchAvailabilityRule[];
  closures: ScheduledClosure[];
  bookings: ScheduledBooking[];
  /** Not the cancelled ones. A customer who didn't come stays, so the owner can still settle the price. */
  directBookings: DirectBooking[];
  tournamentMatches: HostedMatch[];
  /** The times that an offer holds until its Host has answered. */
  heldMatches: HeldMatch[];
  /** Bookings, Direct Bookings and tournament matches that have time on the day. */
  totalBookingsCount: number;
  pendingCount: number;
  confirmedCount: number;
}

export interface PitchWeekScheduleTotals {
  totalBookings: number;
  confirmedBookings: number;
  pendingBookings: number;
  directBookings: number;
  tournamentMatches: number;
  heldMatches: number;
  totalClosures: number;
}

export interface PitchWeekSchedule {
  days: PitchScheduleDay[];
  totals: PitchWeekScheduleTotals;
}

export interface BuildPitchWeekScheduleParams {
  days: WeekDayInfo[];
  pitch: PitchDetail | null | undefined;
  bookings: BookingDetailDto[];
  directBookings?: readonly DirectBooking[];
  /** On any Pitch: only those on this one are kept. */
  tournamentMatches?: readonly HostedMatch[];
  /** On any Pitch, like the matches. */
  heldMatches?: readonly HeldMatch[];
  todayDateStr?: string;
}

export type BadgeTone = "success" | "warning" | "danger" | "neutral";

export interface StatusBadgeInfo {
  label: string;
  tone: BadgeTone;
}

export interface PaymentBadgeInfo {
  label: string;
  tone: BadgeTone;
  isPaid: boolean;
}

export function getBookingStatusBadge(status: BookingDetailDto["status"]): StatusBadgeInfo {
  switch (status) {
    case "PENDING_OWNER_CONFIRMATION":
      return { label: "Pending Confirmation", tone: "warning" };
    case "CONFIRMED":
      return { label: "Confirmed", tone: "success" };
    case "CANCELLED_BY_OWNER":
      return { label: "Cancelled by Owner", tone: "danger" };
    case "CANCELLED_BY_TEAM":
      return { label: "Cancelled by Team", tone: "danger" };
    case "DECLINED":
      return { label: "Declined", tone: "neutral" };
    case "EXPIRED":
      return { label: "Expired", tone: "neutral" };
  }
}

export function getPaymentStatusBadge(
  paymentStatus: BookingDetailDto["paymentStatus"],
): PaymentBadgeInfo {
  switch (paymentStatus) {
    case "PAID_AT_VENUE":
      return { label: "Paid at venue", tone: "success", isPaid: true };
    case "WAIVED":
      return { label: "Waived", tone: "neutral", isPaid: true };
    case "UNPAID":
    default:
      return { label: "Unpaid", tone: "warning", isPaid: false };
  }
}

/**
 * One Pitch's week in Algiers days: each day's Operating Hours (or "Closed"), the active Closures
 * overlapping it, its pending and confirmed Bookings by kickoff time, its Direct Bookings and its tournament matches, with the
 * week's totals.
 */
export function buildPitchWeekSchedule({
  days,
  pitch,
  bookings,
  directBookings = [],
  tournamentMatches = [],
  heldMatches = [],
  todayDateStr,
}: BuildPitchWeekScheduleParams): PitchWeekSchedule {
  const activeClosures = (pitch?.blocks ?? []).filter((b) => b.cancelledAt === null);
  const availabilityRules = pitch?.availabilityRules ?? [];

  // Filter to active schedule bookings: pending confirmation and confirmed
  const scheduleEligibleBookings = bookings.filter(
    (b) => b.status === "CONFIRMED" || b.status === "PENDING_OWNER_CONFIRMATION",
  );

  let totalBookings = 0;
  let confirmedBookings = 0;
  let pendingBookings = 0;
  let totalDirectBookings = 0;
  const countedMatchIds = new Set<string>();
  const countedHeldIds = new Set<string>();
  const countedClosureIds = new Set<string>();

  const scheduleDays: PitchScheduleDay[] = days.map((day) => {
    const isToday = todayDateStr ? day.dateStr === todayDateStr : false;

    // Day time boundaries in Africa/Algiers timezone (UTC+1)
    const dayStartMs = new Date(`${day.dateStr}T00:00:00+01:00`).getTime();
    const dayEndMs = new Date(`${day.dateStr}T23:59:59.999+01:00`).getTime();

    // 1. Operating Rules for this day of week
    const dayRules = availabilityRules
      .filter((r) => r.dayOfWeek === day.dayOfWeek)
      .sort((a, b) => a.startMinute - b.startMinute);

    const isOpen = dayRules.length > 0;
    const operatingHoursLabel = isOpen
      ? dayRules.map((r) => formatTimeRange(r.startMinute, r.endMinute)).join(", ")
      : "Closed";

    // 2. Active Closures overlapping this day
    const dayClosures: ScheduledClosure[] = [];
    for (const closure of activeClosures) {
      const closureStartMs = new Date(closure.startAt).getTime();
      const closureEndMs = new Date(closure.endAt).getTime();

      // Only overlap if strictly intersects the day's time span
      if (closureStartMs < dayEndMs && closureEndMs > dayStartMs) {
        countedClosureIds.add(closure.id);

        const startLocal = utcIsoToAlgiersLocal(closure.startAt);
        const endLocal = utcIsoToAlgiersLocal(closure.endAt);

        let timeLabel: string;
        const startsOnDay = startLocal.dateStr === day.dateStr;
        const endsOnDay = endLocal.dateStr === day.dateStr && endLocal.timeStr !== "00:00";

        if (startsOnDay && endsOnDay) {
          timeLabel = `${startLocal.timeStr} – ${endLocal.timeStr}`;
        } else if (startsOnDay) {
          timeLabel = `From ${startLocal.timeStr}`;
        } else if (endsOnDay) {
          timeLabel = `Until ${endLocal.timeStr}`;
        } else {
          timeLabel = "All day";
        }

        dayClosures.push({
          id: closure.id,
          startAt: closure.startAt,
          endAt: closure.endAt,
          reason: closure.reason,
          timeLabel,
        });
      }
    }

    // 3. Bookings overlapping this day (pending or confirmed)
    const dayBookings: ScheduledBooking[] = [];
    for (const b of scheduleEligibleBookings) {
      const bStartMs = new Date(b.startAt).getTime();
      const bEndMs = new Date(b.endAt).getTime();

      if (bStartMs < dayEndMs && bEndMs > dayStartMs) {
        const isPending = b.status === "PENDING_OWNER_CONFIRMATION";
        const isConfirmed = b.status === "CONFIRMED";

        totalBookings += 1;
        if (isConfirmed) confirmedBookings += 1;
        if (isPending) pendingBookings += 1;

        dayBookings.push({
          id: b.id,
          startAt: b.startAt,
          endAt: b.endAt,
          timeRangeLabel: `${formatAlgiersTime(b.startAt)} – ${formatAlgiersTime(b.endAt)}`,
          status: b.status as "CONFIRMED" | "PENDING_OWNER_CONFIRMATION",
          paymentStatus: b.paymentStatus,
          priceAmountMinor: b.priceAmountMinor,
          currency: b.currency,
          format: b.format,
          durationMinutes: b.durationMinutes,
          challengerTeamName: b.challengerTeam?.name ?? "Challenger Team",
          opponentTeamName: b.opponentTeam?.name ?? "Opponent Team",
          isPending,
          isConfirmed,
          raw: b,
        });
      }
    }

    // Sort bookings by kickoff time ascending
    dayBookings.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

    const dayDirectBookings = directBookings.filter(
      (d) => d.status !== "CANCELLED" && new Date(d.startAt).getTime() < dayEndMs && new Date(d.endAt).getTime() > dayStartMs,
    );
    const directCount = dayDirectBookings.filter((d) => d.status === "BOOKED").length;
    totalBookings += directCount;
    totalDirectBookings += directCount;

    const isHere = (m: HostedMatch | HeldMatch) =>
      m.pitchId === pitch?.id && new Date(m.startAt).getTime() < dayEndMs && new Date(m.endAt).getTime() > dayStartMs;
    const dayTournamentMatches = tournamentMatches.filter(isHere);
    for (const m of dayTournamentMatches) countedMatchIds.add(m.id);
    const dayHeldMatches = heldMatches.filter(isHere);
    for (const m of dayHeldMatches) countedHeldIds.add(m.id);

    const pendingCount = dayBookings.filter((b) => b.isPending).length;
    const confirmedCount = dayBookings.filter((b) => b.isConfirmed).length;

    return {
      dayOfWeek: day.dayOfWeek,
      dateStr: day.dateStr,
      dayLabel: day.dayLabel,
      dateLabel: day.dateLabel,
      fullLabel: day.fullLabel,
      isToday,
      isOpen,
      operatingHoursLabel,
      operatingRules: dayRules,
      closures: dayClosures,
      bookings: dayBookings,
      directBookings: dayDirectBookings,
      tournamentMatches: dayTournamentMatches,
      heldMatches: dayHeldMatches,
      totalBookingsCount: dayBookings.length + directCount + dayTournamentMatches.length,
      pendingCount,
      confirmedCount,
    };
  });

  return {
    days: scheduleDays,
    totals: {
      totalBookings: totalBookings + countedMatchIds.size,
      confirmedBookings,
      pendingBookings,
      directBookings: totalDirectBookings,
      tournamentMatches: countedMatchIds.size,
      heldMatches: countedHeldIds.size,
      totalClosures: countedClosureIds.size,
    },
  };
}
