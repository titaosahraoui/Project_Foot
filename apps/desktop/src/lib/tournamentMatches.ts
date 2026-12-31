import { TOURNAMENT_DISPUTE_HOURS, type BookingDetailDto, type Shootout, type Tournament, type TournamentMatch, type TournamentScoreInput } from "@footconnect/shared";
import type { BookingTone } from "./bookingPresentation";
import { formatAlgiersDateTime, formatAlgiersTime } from "./formatTime";
import { matchTeams, stageLabel } from "./tournaments";

type Score = NonNullable<TournamentMatch["score"]>;

/** "Semi-final 1", or "Final", because there is one. In a group, "Group A, match 5". */
export function matchName(match: TournamentMatch, matches: readonly TournamentMatch[]): string {
  if (match.stage === "GROUP") return `${stageLabel(match)}, match ${match.number}`;
  if (match.stage === "FINAL") return stageLabel(match);
  const before = matches.filter((m) => m.stage === match.stage && m.number < match.number).length;
  return `${stageLabel(match)} ${before + 1}`;
}

/** Where a Team of the knockout comes from: "First of group A" or "Winner of semi-final 1". */
export function sourceLabel(source: string, matches: readonly TournamentMatch[]): string {
  if (!source.startsWith("W")) return `${source.endsWith("1") ? "First" : "Second"} of group ${source[0]}`;
  const before = matches.find(({ number }) => number === Number(source.slice(1)));
  return `Winner of ${before ? lowerFirst(matchName(before, matches)) : "the match before"}`;
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** The two Teams once both are known, and until then the match's name. */
export const matchTitle = (match: TournamentMatch, matches: readonly TournamentMatch[]): string =>
  match.homeTeam && match.awayTeam ? matchTeams(match) : matchName(match, matches);

/** "2–1", "2–2, 4–3 on penalties" or "3–0, Walkover". A level Walkover is when neither Team came or could play. */
export function scoreLabel({ homeScore, awayScore, shootout, walkover }: Score): string {
  if (walkover && homeScore === awayScore) return "Both Teams lose, Walkover";
  const score = `${homeScore}–${awayScore}`;
  if (walkover) return `${score}, Walkover`;
  return shootout ? `${score}, ${shootout.homeScore}–${shootout.awayScore} on penalties` : score;
}

/** Null for a draw, when neither Team came, and before the score. */
export function winningSide(score: Score | null): "home" | "away" | null {
  if (!score) return null;
  const { homeScore, awayScore } = score.homeScore === score.awayScore && score.shootout ? score.shootout : score;
  return homeScore === awayScore ? null : homeScore > awayScore ? "home" : "away";
}

/** Its state in the owner's words. It always says Tournament, so its colour never stands alone. */
export function matchStatus(match: TournamentMatch, now: Date): { label: string; tone: BookingTone } {
  const state = () => {
    if (match.score) return scoreLabel(match.score);
    if (!match.bookingId || now < new Date(match.startAt)) return null;
    if (now < new Date(match.endAt)) return "playing now";
    return match.missingScore?.from === "ADMIN" ? "an Admin decides the score" : "score missing";
  };
  return { label: ["Tournament", state()].filter(Boolean).join(", "), tone: "tournament" };
}

/** A match that has its time on a Pitch, as Today and Schedule show it beside the Bookings. */
export interface HostedMatch extends Pick<TournamentMatch, "id" | "pitchId" | "startAt" | "endAt"> {
  status: "TOURNAMENT_MATCH";
  title: string;
  match: TournamentMatch;
  tournament: Tournament;
}

/** The matches that have time on the Pitches in from..to, in order. */
export function hostedMatches(tournaments: readonly Tournament[], { from, to }: { from: string; to: string }): HostedMatch[] {
  return tournaments
    .flatMap((tournament) =>
      tournament.matches
        .filter((match) => match.hasTime && match.startAt < to && match.endAt > from)
        .map((match) => ({
          id: match.id,
          pitchId: match.pitchId,
          startAt: match.startAt,
          endAt: match.endAt,
          status: "TOURNAMENT_MATCH" as const,
          title: matchTitle(match, tournament.matches),
          match,
          tournament,
        })),
    )
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
}

/** The Bookings without those of tournament matches, which `hostedMatches` has already. Only they have no Challenge. */
export const ordinaryBookings = <T extends Pick<BookingDetailDto, "challengeId">>(bookings: readonly T[]): T[] =>
  bookings.filter((booking) => booking.challengeId !== null);

/** The match has ended, and the Pitch Owner can still give its score. */
export const canEnterScore = ({ missingScore, endAt }: Pick<TournamentMatch, "missingScore" | "endAt">, now: Date): boolean =>
  missingScore !== null && missingScore.from !== "ADMIN" && new Date(endAt) <= now;

export interface ScoreForm {
  homeScore: number;
  awayScore: number;
  /** As typed, also while the score isn't level and nobody needs it. */
  shootout: Shootout;
}

/** The score as the API takes it, or what is wrong with it. Penalties are only for a knockout match that ended level. */
export function checkScoreForm(
  { stage }: Pick<TournamentMatch, "stage">,
  { homeScore, awayScore, shootout }: ScoreForm,
): { needsShootout: boolean; input: TournamentScoreInput | null; problem: string | null } {
  const needsShootout = stage !== "GROUP" && homeScore === awayScore;
  if (!needsShootout) return { needsShootout, input: { homeScore, awayScore }, problem: null };
  if (shootout.homeScore === shootout.awayScore) return { needsShootout, input: null, problem: "One Team wins the penalties. Enter different numbers." };
  return { needsShootout, input: { homeScore, awayScore, shootout }, problem: null };
}

/** Who gives a score that is missing, and until when. */
export function missingScoreCopy({ from, by }: NonNullable<TournamentMatch["missingScore"]>): string {
  if (from === "ADMIN" || !by) return "The Captains didn't agree on it in time, so an Admin decides.";
  const until = formatAlgiersDateTime(by);
  return from === "PITCH_OWNER"
    ? `Enter it by ${until}. After that, FootConnect asks both Captains.`
    : `Both Captains are asked for it until ${until}. You can still enter it until they agree.`;
}

/** What the owner should know about a match, besides its time and its score. Null when the score form says it. */
export function matchNote(match: TournamentMatch, { status, matches }: Pick<Tournament, "status" | "matches">, now: Date): string | null {
  const { score, bookingId, missingScore } = match;
  // A Walkover without a Booking was never played, so no Captain has a score to dispute.
  if (score && !bookingId) return "This match isn't played, because a Team left the tournament or didn't come to the match before.";
  if (score) return `You can't change it. For ${TOURNAMENT_DISPUTE_HOURS} hours after you enter a score, each Captain can dispute it, and an Admin then decides.`;
  if (missingScore?.from === "ADMIN") return missingScoreCopy(missingScore);
  if (missingScore) return canEnterScore(match, now) ? null : `You can enter the score once the match has ended, at ${formatAlgiersTime(match.endAt)}.`;
  if (status === "CANCELLED") return "The tournament is cancelled, so this match isn't played.";
  if (!match.hasTime) return `This match has no time on the Pitch.${match.canMove ? " If both Teams can come, move it to give it one." : ""}`;
  if (match.stage === "GROUP") return "The draw decides which Teams play it.";
  const [home, away] = [match.homeTeam?.name ?? lowerFirst(sourceLabel(match.home, matches)), match.awayTeam?.name ?? lowerFirst(sourceLabel(match.away, matches))];
  return `Its Teams aren't known yet: ${home} v ${away}.`;
}

const ROUND_NAMES: Record<Exclude<TournamentMatch["stage"], "GROUP">, string> = {
  QUARTER_FINAL: "Quarter-finals",
  SEMI_FINAL: "Semi-finals",
  FINAL: "Final",
};

/** The rounds after the groups, in the order they are played. */
export function knockoutRounds(matches: readonly TournamentMatch[]): { name: string; matches: TournamentMatch[] }[] {
  return (["QUARTER_FINAL", "SEMI_FINAL", "FINAL"] as const)
    .map((stage) => ({ name: ROUND_NAMES[stage], matches: matches.filter((m) => m.stage === stage).sort((a, b) => a.number - b.number) }))
    .filter((round) => round.matches.length > 0);
}

/**
 * A Team that goes on is in its next match as soon as the score is in, so a Team without one is out. The final
 * under way is the last thing a Team does.
 */
export function hasMatchesLeft(matches: readonly TournamentMatch[], teamId: string, now: Date): boolean {
  const own = matches.filter((m) => m.homeTeam?.id === teamId || m.awayTeam?.id === teamId);
  const group = own.find((m) => m.stage === "GROUP")?.group;
  return [...own, ...matches.filter((m) => m.stage === "GROUP" && m.group === group)].some(
    (m) => m.score === null && !(m.stage === "FINAL" && m.bookingId && new Date(m.startAt) <= now),
  );
}
