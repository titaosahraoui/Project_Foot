import type { BookingDetailDto, MatchDetail, MatchResultViewerState } from "@footconnect/shared";
import { FORMAT_LABEL } from "./booking-flow";
import { formatDzd } from "./money";
import type { StatusKind } from "./status-words";
import { formatClock, formatDue, formatDuration, formatWhen } from "./time-words";

export type MatchPageState =
  | "upcoming"
  | "playing"
  | "score-due"
  | "waiting"
  | "majority"
  | "verified"
  | "disputed"
  | "cancelled"
  | "no-show";

export interface MatchPageView {
  state: MatchPageState;
  status: { kind: StatusKind; label: string };
  line: string;
  primary?: { label: string; action: "lineup" | "score" | "dispute" | "challenge" };
}

type Side = "home" | "away";

/** The three parties who submit a score: both Captains and the Pitch Owner. */
const SCORE_PARTIES = 3;
const CAPTAIN_ROLE: Record<Side, string> = { home: "HOME_CAPTAIN", away: "AWAY_CAPTAIN" };

/** A score in the header's order, home first, with an en dash: "2–1". */
export function scoreWords(home: number, away: number): string {
  return `${home}–${away}`;
}

/** "+12 Elo", "−9 Elo" with a minus sign, "±0 Elo". */
export function eloChangeWords(change: number): string {
  if (change > 0) return `+${change} Elo`;
  if (change < 0) return `−${Math.abs(change)} Elo`;
  return "±0 Elo";
}

function toIso(value: string | Date): string {
  return typeof value === "string" ? value : value.toISOString();
}

/** A match status as a word for lists, where the viewer's own part isn't known. */
export function matchStatusWords(status: MatchDetail["status"]): {
  kind: StatusKind;
  label: string;
} {
  switch (status) {
    case "SCHEDULED":
      return { kind: "confirmed", label: "Confirmed" };
    case "AWAITING_RESULTS":
    case "CONSENSUS_PENDING":
      return { kind: "waiting", label: "Waiting for scores" };
    case "VERIFIED":
      return { kind: "verified", label: "Verified" };
    case "DISPUTED":
      return { kind: "disputed", label: "Disputed" };
    case "CANCELLED":
      return { kind: "closed", label: "Cancelled" };
    case "NO_SHOW":
      return { kind: "closed", label: "No-show" };
  }
}

const WAITING = { kind: "waiting", label: "Waiting for scores" } as const;

/**
 * What the match page says and offers, from the match's state and the viewer's side.
 * The others' scores stay hidden until the window closes: only the viewer's own
 * submission and the agreed score are ever shown.
 */
export function presentMatchPage(input: {
  match: MatchDetail;
  result: MatchResultViewerState | null;
  viewerSide: Side | null;
  ratingEntry?: { ratingChange: number; ratingAfter: number } | null;
  booking?: Pick<
    BookingDetailDto,
    "cancelledAt" | "cancelledByUserId" | "cancellationReason"
  > | null;
  now: Date;
}): MatchPageView {
  const { match, result, viewerSide, ratingEntry, booking, now } = input;
  const actions = match.viewerActions;
  const nowMs = now.getTime();

  switch (match.status) {
    case "CANCELLED":
      return {
        state: "cancelled",
        status: { kind: "closed", label: "Cancelled" },
        line: cancelledLine(match, booking, now),
        primary: { label: "Open the challenge", action: "challenge" },
      };
    case "NO_SHOW":
      return {
        state: "no-show",
        status: { kind: "closed", label: "No-show" },
        line: "Recorded as a no-show.",
      };
    case "DISPUTED":
      return {
        state: "disputed",
        status: { kind: "disputed", label: "Disputed" },
        line: "An Admin is reviewing this result.",
      };
    case "VERIFIED":
      return {
        state: "verified",
        status: { kind: "verified", label: "Verified" },
        line: verifiedLine(result, viewerSide, ratingEntry),
      };
  }

  if (match.status === "SCHEDULED" && nowMs < Date.parse(match.startAt)) {
    return {
      state: "upcoming",
      status: { kind: "confirmed", label: "Confirmed" },
      line: `Kick-off ${formatWhen(match.startAt, now)}`,
      ...(actions.canSubmitLineup
        ? { primary: { label: "Set lineup", action: "lineup" as const } }
        : {}),
    };
  }
  if (match.status === "SCHEDULED" && nowMs < Date.parse(match.endAt)) {
    return {
      state: "playing",
      status: { kind: "confirmed", label: "Playing now" },
      line: `Playing now, until ${formatClock(match.endAt)}`,
    };
  }

  const window = result?.consensusWindow;
  if (window?.status === "OPEN" && nowMs < Date.parse(toIso(window.closesAt))) {
    const agreed = scoreWords(window.proposedHomeScore, window.proposedAwayScore);
    const until = formatWhen(toIso(window.closesAt), now);
    if (viewerSide && window.dissentingRole === CAPTAIN_ROLE[viewerSide]) {
      return {
        state: "majority",
        status: { kind: "disputed", label: "Others agreed" },
        line: `The others agreed on ${agreed}. You can dispute until ${until}.`,
        ...(actions.canDispute
          ? { primary: { label: "Dispute", action: "dispute" as const } }
          : {}),
      };
    }
    const dissenter =
      window.dissentingRole === "HOME_CAPTAIN"
        ? match.homeTeam.name
        : window.dissentingRole === "AWAY_CAPTAIN"
          ? match.awayTeam.name
          : "The Pitch Owner";
    return {
      state: "waiting",
      status: WAITING,
      line: `Agreed on ${agreed}. ${dissenter} can dispute until ${until}.`,
    };
  }

  const submitted = result?.hasViewerSubmitted ?? false;
  const deadline = actions.resultDeadline ?? null;
  const due = deadline ? formatDue(deadline, now) : null;

  if (actions.canSubmitResult && !submitted && due && !due.passed) {
    return {
      state: "score-due",
      status: { kind: "score-due", label: "Score due" },
      line: `Submit the score by ${formatWhen(deadline!, now)}`,
      primary: { label: "Submit the score", action: "score" },
    };
  }

  const left = Math.max(0, SCORE_PARTIES - (result?.submittedRoleCount ?? 0));
  const waitingFor = `Waiting for ${left} more ${left === 1 ? "score" : "scores"}.`;
  const mine = result?.mySubmission;
  if (submitted && mine) {
    return {
      state: "waiting",
      status: WAITING,
      line: `You submitted ${scoreWords(mine.homeScore, mine.awayScore)}. ${waitingFor}`,
    };
  }
  if (due?.passed) return { state: "waiting", status: WAITING, line: due.text };
  return { state: "waiting", status: WAITING, line: waitingFor };
}

function verifiedLine(
  result: MatchResultViewerState | null,
  side: Side | null,
  rating: { ratingChange: number; ratingAfter: number } | null | undefined,
): string {
  const final = result?.result;
  if (!final) return "Verified";
  const score = scoreWords(final.homeScore, final.awayScore);
  if (!side) return score;
  const mine = side === "home" ? final.homeScore : final.awayScore;
  const theirs = side === "home" ? final.awayScore : final.homeScore;
  const outcome = mine > theirs ? "Win" : mine < theirs ? "Loss" : "Draw";
  const parts = [outcome, score];
  if (rating) parts.push(`${eloChangeWords(rating.ratingChange)}, now ${rating.ratingAfter}`);
  return parts.join(" · ");
}

function cancelledLine(
  match: MatchDetail,
  booking:
    | Pick<BookingDetailDto, "cancelledAt" | "cancelledByUserId" | "cancellationReason">
    | null
    | undefined,
  now: Date,
): string {
  if (!booking?.cancelledAt) return "Cancelled";
  const by =
    booking.cancelledByUserId === match.homeCaptainId
      ? match.homeTeam.name
      : booking.cancelledByUserId === match.awayCaptainId
        ? match.awayTeam.name
        : "the Pitch Owner";
  const parts = [`Cancelled by ${by}`, formatWhen(toIso(booking.cancelledAt), now)];
  if (booking.cancellationReason) parts.push(booking.cancellationReason);
  return parts.join(" · ");
}

/** The header's terms: "5v5 · 60 min · 4,000 DZD, paid at the Pitch". */
export function matchTermsWords(
  match: Pick<MatchDetail, "format" | "startAt" | "endAt" | "priceAmountMinor" | "paymentStatus">,
): string {
  const minutes = matchMinutes(match);
  const paid = match.paymentStatus === "UNPAID" ? "pay at the Pitch" : "paid at the Pitch";
  return [
    FORMAT_LABEL[match.format],
    formatDuration(minutes),
    `${formatDzd(match.priceAmountMinor)}, ${paid}`,
  ].join(" · ");
}

export interface TimelineStep {
  label: string;
  when?: string;
  done: boolean;
}

/**
 * The match's short story: requested, confirmed, kick-off, scores and verified, or the
 * cancellation. The Booking's steps wait for the Booking to load.
 */
export function matchTimeline(input: {
  match: Pick<MatchDetail, "status" | "startAt">;
  booking: Pick<BookingDetailDto, "createdAt" | "confirmedAt" | "cancelledAt"> | null | undefined;
  result: MatchResultViewerState | null;
  now: Date;
}): TimelineStep[] {
  const { match, booking, result, now } = input;
  const steps: TimelineStep[] = [];
  if (booking) {
    steps.push({
      label: "Booking requested",
      when: formatWhen(booking.createdAt, now),
      done: true,
    });
    if (booking.confirmedAt) {
      steps.push({
        label: "Pitch Owner confirmed",
        when: formatWhen(booking.confirmedAt, now),
        done: true,
      });
    }
  }
  if (match.status === "CANCELLED") {
    steps.push({
      label: "Cancelled",
      ...(booking?.cancelledAt ? { when: formatWhen(booking.cancelledAt, now) } : {}),
      done: true,
    });
    return steps;
  }
  steps.push({
    label: "Kick-off",
    when: formatWhen(match.startAt, now),
    done: now.getTime() >= Date.parse(match.startAt),
  });
  const count = result?.submittedRoleCount ?? 0;
  const verifiedAt = result?.result?.verifiedAt;
  steps.push({
    label: "Scores",
    when: `${count} of ${SCORE_PARTIES} in`,
    done: count >= SCORE_PARTIES || !!verifiedAt,
  });
  steps.push({
    label: "Verified",
    ...(verifiedAt ? { when: formatWhen(toIso(verifiedAt), now) } : {}),
    done: !!verifiedAt,
  });
  return steps;
}

/** The viewer's side from their role in the match: home or away for a Team's Players and Captain. */
export function viewerSideOf(role: string): Side | null {
  if (role.startsWith("HOME_")) return "home";
  if (role.startsWith("AWAY_")) return "away";
  return null;
}

/** The match's length in minutes, from its scheduled times. */
export function matchMinutes(match: Pick<MatchDetail, "startAt" | "endAt">): number {
  return Math.round((Date.parse(match.endAt) - Date.parse(match.startAt)) / 60000);
}

/** The Pitch named with its address: "Hydra Arena · 12 Rue Djamel Cherif, Hydra". */
export function matchPlaceWords(pitch: { name: string; address?: string | null }): string {
  return [pitch.name, pitch.address].filter(Boolean).join(" · ");
}
