import {
  tournamentStageName,
  type BookingDetailDto,
  type MatchDetail,
  type MatchResultViewerState,
  type MatchTournament,
  type Shootout,
} from "@footconnect/shared";
import { FORMAT_LABEL } from "./booking-flow";
import { formatDzd } from "./money";
import { signedChange } from "./rating-display";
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

/** "Casbah United won 4–3 on penalties". */
export function shootoutWords({ homeScore, awayScore }: Shootout, home: string, away: string): string {
  return homeScore > awayScore
    ? `${home} won ${scoreWords(homeScore, awayScore)} on penalties`
    : `${away} won ${scoreWords(awayScore, homeScore)} on penalties`;
}

/** "Hydra Cup · Semi-final". */
export function matchTournamentWords(tournament: MatchTournament): string {
  return `${tournament.name} · ${tournamentStageName(tournament)}`;
}

/** "+12 Elo", "−9 Elo" with a minus sign, "±0 Elo". */
export function eloChangeWords(change: number): string {
  return `${signedChange(change)} Elo`;
}

export function toIso(value: string | Date): string {
  return typeof value === "string" ? value : value.toISOString();
}

const WAITING = { kind: "waiting", label: "Waiting for scores" } as const;
/** A tournament match has one score, the Pitch Owner's. */
const WAITING_FOR_ONE = { kind: "waiting", label: "Waiting for the score" } as const;
const ENTERED = { kind: "waiting", label: "Score entered" } as const;

/** A match status as a word for lists, where the viewer's own part isn't known. */
export function matchStatusWords(
  status: MatchDetail["status"],
  tournament?: MatchTournament,
): {
  kind: StatusKind;
  label: string;
} {
  switch (status) {
    case "SCHEDULED":
      return { kind: "confirmed", label: "Confirmed" };
    case "AWAITING_RESULTS":
      return tournament ? WAITING_FOR_ONE : WAITING;
    case "CONSENSUS_PENDING":
      return tournament ? ENTERED : WAITING;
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

/**
 * What the match page says and offers, from the match's state and the viewer's side.
 * The others' scores stay hidden until the window closes: only the viewer's own
 * submission and the agreed score are ever shown. A tournament match has the Pitch Owner's
 * score instead, which everyone sees at once (ADR 0012).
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
        ...(match.tournament
          ? {}
          : { primary: { label: "Open the challenge", action: "challenge" as const } }),
      };
    case "NO_SHOW":
      return {
        state: "no-show",
        status: { kind: "closed", label: "No-show" },
        line: match.tournament ? "Recorded as a no-show, so it's a Walkover." : "Recorded as a no-show.",
      };
    case "DISPUTED":
      return {
        state: "disputed",
        status: { kind: "disputed", label: "Disputed" },
        line:
          match.tournament && result?.consensusWindow
            ? `${enteredLine(match, result)} An Admin is reviewing it.`
            : "An Admin is reviewing this result.",
      };
    case "VERIFIED":
      return {
        state: "verified",
        status: { kind: "verified", label: "Verified" },
        line: verifiedLine(match, result, viewerSide, ratingEntry),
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

  if (match.tournament) return tournamentScoreView(match, result, now);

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

/** "Casbah United won 4–3 on penalties. ", before what else is said, or nothing. */
const shootoutSentence = (match: MatchDetail, shootout: Shootout | null | undefined): string =>
  shootout ? `${shootoutWords(shootout, match.homeTeam.name, match.awayTeam.name)}. ` : "";

const enteredLine = (match: MatchDetail, result: MatchResultViewerState): string =>
  `${shootoutSentence(match, result.shootout)}The Pitch Owner entered this score.`;

/**
 * A tournament match after its scheduled end: the Pitch Owner's score, which a Captain can dispute
 * until the time is up. When the Pitch Owner forgets it, the Captains are asked.
 */
function tournamentScoreView(match: MatchDetail, result: MatchResultViewerState | null, now: Date): MatchPageView {
  const actions = match.viewerActions;
  const window = result?.consensusWindow;
  if (result && window) {
    const line = enteredLine(match, result);
    const closesAt = toIso(window.closesAt);
    if (now.getTime() >= Date.parse(closesAt)) {
      return { state: "waiting", status: ENTERED, line: `${line} The time to dispute it is over.` };
    }
    const until = formatWhen(closesAt, now);
    return actions.canDispute
      ? {
          state: "majority",
          status: ENTERED,
          line: `${line} You can dispute it until ${until}.`,
          primary: { label: "Dispute", action: "dispute" },
        }
      : { state: "waiting", status: ENTERED, line: `${line} A Captain can dispute it until ${until}.` };
  }

  const waiting = (line: string): MatchPageView => ({ state: "waiting", status: WAITING_FOR_ONE, line });
  // Only the Captains have a deadline, once they are asked.
  const deadline = actions.resultDeadline;
  if (!deadline) return waiting("The Pitch Owner enters the score.");
  const due = formatDue(deadline, now);
  if (due.passed) return waiting(due.text);
  const mine = result?.mySubmission;
  if (mine) {
    return waiting(
      `You submitted ${scoreWords(mine.homeScore, mine.awayScore)}. ${shootoutSentence(match, mine.shootout)}It counts once the other Captain gives the same score.`,
    );
  }
  const by = formatWhen(deadline, now);
  if (!actions.canSubmitResult) {
    return waiting(`The Pitch Owner didn't enter the score. The Captains can until ${by}.`);
  }
  return {
    state: "score-due",
    status: { kind: "score-due", label: "Score due" },
    line: `The Pitch Owner didn't enter the score. Submit it by ${by}.`,
    primary: { label: "Submit the score", action: "score" },
  };
}

function verifiedLine(
  match: MatchDetail,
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
  if (result.shootout) parts.push(shootoutWords(result.shootout, match.homeTeam.name, match.awayTeam.name));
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
  const when = formatWhen(toIso(booking.cancelledAt), now);
  if (match.tournament) return ["Cancelled", when, booking.cancellationReason].filter(Boolean).join(" · ");
  const by =
    booking.cancelledByUserId === match.homeCaptainId
      ? match.homeTeam.name
      : booking.cancelledByUserId === match.awayCaptainId
        ? match.awayTeam.name
        : "the Pitch Owner";
  const parts = [`Cancelled by ${by}`, when];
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
 * cancellation. The Booking's steps wait for the Booking to load. A tournament match has none: its
 * Host booked the Pitch, and one score is entered.
 */
export function matchTimeline(input: {
  match: Pick<MatchDetail, "status" | "startAt" | "tournament">;
  booking: Pick<BookingDetailDto, "createdAt" | "confirmedAt" | "cancelledAt"> | null | undefined;
  result: MatchResultViewerState | null;
  now: Date;
}): TimelineStep[] {
  const { match, booking, result, now } = input;
  const steps: TimelineStep[] = [];
  if (booking && !match.tournament) {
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
  if (match.tournament && match.status === "NO_SHOW") {
    steps.push({ label: "Walkover", done: true });
    return steps;
  }
  const count = result?.submittedRoleCount ?? 0;
  const verifiedAt = result?.result?.verifiedAt;
  if (match.tournament) {
    const enteredAt = result?.consensusWindow?.opensAt ?? verifiedAt;
    steps.push({
      label: "Score entered",
      ...(enteredAt ? { when: formatWhen(toIso(enteredAt), now) } : {}),
      done: !!enteredAt,
    });
  } else {
    steps.push({
      label: "Scores",
      when: `${count} of ${SCORE_PARTIES} in`,
      done: count >= SCORE_PARTIES || !!verifiedAt,
    });
  }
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
