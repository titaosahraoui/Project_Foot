import {
  CITIES,
  TOURNAMENT_DAY_STARTS_AT_MINUTE,
  tournamentStageName,
  tournamentStageSchema,
  type PlayerEntry,
  type PlayerTournament,
  type TeamDetail,
  type Tournament,
  type TournamentEntryCheck,
  type TournamentMatch,
  type TournamentStage,
  type TournamentStanding,
  type TournamentSummary,
} from "@footconnect/shared";
import { FORMAT_LABEL } from "./booking-flow";
import { scoreWords, shootoutWords } from "./match-page";
import { formatDzd } from "./money";
import { signedChange } from "./rating-display";
import type { StatusKind } from "./status-words";
import { recordWords } from "./team-words";
import { formatClock, formatDate, formatDuration } from "./time-words";

export interface StatusWords {
  word: string;
  kind: StatusKind;
}

/** Where a tournament stands. `draw` is after entries close, while the draw hasn't been made. */
export type TournamentPhase = "open" | "draw" | "drawn" | "finished" | "cancelled";

export const PHASE_STATUS: Record<TournamentPhase, StatusWords> = {
  open: { word: "Open for entries", kind: "confirmed" },
  draw: { word: "Entries closed", kind: "waiting" },
  drawn: { word: "Draw made", kind: "confirmed" },
  finished: { word: "Finished", kind: "verified" },
  cancelled: { word: "Cancelled", kind: "closed" },
};

export function tournamentPhase(
  { status, closesAt, endAt }: Pick<TournamentSummary, "status" | "closesAt" | "endAt">,
  now: Date,
): TournamentPhase {
  if (status === "CANCELLED") return "cancelled";
  if (status === "DRAWN") return new Date(endAt) <= now ? "finished" : "drawn";
  return new Date(closesAt) <= now ? "draw" : "open";
}

/** The first kick-off, and the end of the last match. */
export function tournamentDates(matches: readonly { startAt: string; endAt: string }[]): { startAt: string; endAt: string } {
  return {
    startAt: matches.map((m) => m.startAt).sort()[0]!,
    endAt: matches.map((m) => m.endAt).sort().at(-1)!,
  };
}

export const phaseOf = (tournament: Pick<Tournament, "status" | "closesAt" | "matches">, now: Date): TournamentPhase =>
  tournamentPhase({ ...tournament, endAt: tournamentDates(tournament.matches).endAt }, now);

/** A moment before 06:00 counts with the evening before: that evening's date, "Mon 8 Feb". */
export const eveningOf = (iso: string): string =>
  formatDate(new Date(Date.parse(iso) - TOURNAMENT_DAY_STARTS_AT_MINUTE * 60_000).toISOString());

/** "Mon 8 Feb to Fri 12 Feb". */
export function datesWords({ startAt, endAt }: { startAt: string; endAt: string }): string {
  const [first, last] = [eveningOf(startAt), eveningOf(endAt)];
  return first === last ? first : `${first} to ${last}`;
}

/** "5v5 · 60 min · 8 places". */
export const termsWords = (t: Pick<Tournament, "format" | "durationMinutes" | "places">): string =>
  `${FORMAT_LABEL[t.format]} · ${formatDuration(t.durationMinutes)} · ${t.places} places`;

export const entryFeeWords = (amountMinor: number): string => (amountMinor === 0 ? "Free" : formatDzd(amountMinor));

/** Who the Teams deal with about money, said wherever the Entry Fee is: FootConnect handles none of it (Spec 27). */
export function collectsWords(t: Pick<Tournament, "hostId" | "pitchOwnerId" | "host" | "entryFeeAmountMinor">): string {
  const who = `${t.host.displayName}, ${t.hostId === t.pitchOwnerId ? "the Pitch Owner" : "a Player"},`;
  return `${who} ${t.entryFeeAmountMinor > 0 ? "collects the Entry Fee and " : ""}gives the prize. FootConnect doesn't.`;
}

/** What a list says about a tournament beside its name and dates. */
export const listedTerms = (
  t: Pick<TournamentSummary, "hostId" | "host" | "city" | "format" | "entryFeeAmountMinor" | "accepted" | "places">,
  viewerId: string | undefined,
): string[] => [
  ...(t.hostId === viewerId ? ["You're the Host"] : []),
  CITIES[t.city].name,
  FORMAT_LABEL[t.format],
  t.entryFeeAmountMinor > 0 ? `Entry Fee ${entryFeeWords(t.entryFeeAmountMinor)} to ${t.host.displayName}` : "Free entry",
  `${t.accepted} of ${t.places} Teams`,
];

const STAGE_MATCHES: Record<TournamentStage, string> = {
  GROUP: "Group matches",
  QUARTER_FINAL: "Quarter-finals",
  SEMI_FINAL: "Semi-finals",
  FINAL: "Final",
};
const lowerFirst = (text: string) => text[0]!.toLowerCase() + text.slice(1);

/** Matches in the order they are played, by the evening they count with. */
export function matchesByDay<T extends { number: number; startAt: string }>(matches: readonly T[]): { date: string; matches: T[] }[] {
  const days = new Map<string, T[]>();
  for (const match of [...matches].sort((a, b) => a.startAt.localeCompare(b.startAt) || a.number - b.number)) {
    const date = eveningOf(match.startAt);
    days.set(date, [...(days.get(date) ?? []), match]);
  }
  return [...days].map(([date, ofDay]) => ({ date, matches: ofDay }));
}

/** The knockout's matches by round, in the order they are played. */
export function knockoutRounds<T extends Pick<TournamentMatch, "stage" | "number">>(matches: readonly T[]): { title: string; matches: T[] }[] {
  return tournamentStageSchema.options
    .filter((stage) => stage !== "GROUP")
    .map((stage) => ({
      title: STAGE_MATCHES[stage],
      matches: matches.filter((m) => m.stage === stage).sort((a, b) => a.number - b.number),
    }))
    .filter((round) => round.matches.length > 0);
}

export interface PossibleDate {
  date: string;
  stages: string;
  kickOffs: string;
  /** What the Team already plays that evening, or during one of its matches. */
  clashes: string[];
}

/** Every evening a Team could play before the draw is made, with the matches it already has then. */
export function possibleDates(
  matches: TournamentEntryCheck["schedule"],
  own: TournamentEntryCheck["matches"] = [],
): PossibleDate[] {
  return matchesByDay(matches).map(({ date, matches: ofDay }) => {
    const stages = tournamentStageSchema.options.filter((stage) => ofDay.some((m) => m.stage === stage));
    const [first, last] = [ofDay[0]!, ofDay.at(-1)!].map((m) => formatClock(m.startAt));
    return {
      date,
      stages: stages.map((stage, i) => (i === 0 ? STAGE_MATCHES[stage] : lowerFirst(STAGE_MATCHES[stage]))).join(" and "),
      kickOffs: first === last ? `Kick-off at ${first}` : `Kick-off from ${first} to ${last}`,
      clashes: own
        .filter((m) => eveningOf(m.startAt) === date || ofDay.some((t) => m.startAt < t.endAt && t.startAt < m.endAt))
        .map((m) => `${m.opponentName}, ${formatClock(m.startAt)}–${formatClock(m.endAt)}`),
    };
  });
}

/** "Group A", "Semi-final 1", "Final". */
export function stageName(
  match: Pick<TournamentMatch, "stage" | "group" | "number">,
  matches: readonly Pick<TournamentMatch, "stage" | "number">[],
): string {
  const name = tournamentStageName(match);
  if (match.stage === "GROUP" || match.stage === "FINAL") return name;
  return `${name} ${matches.filter((m) => m.stage === match.stage && m.number <= match.number).length}`;
}

/** Where a knockout Team comes from while it isn't known: "First of group A", "Winner of semi-final 1". */
function sourceName(source: string, matches: readonly TournamentMatch[]): string {
  if (!source.startsWith("W")) return `${source.endsWith("1") ? "First" : "Second"} of group ${source[0]}`;
  const from = matches.find((m) => m.number === Number(source.slice(1)));
  return from ? `Winner of ${lowerFirst(stageName(from, matches))}` : "To be decided";
}

export interface MatchSide {
  team: TournamentMatch["homeTeam"];
  name: string;
  goals: number | null;
}

export interface MatchView {
  when: string;
  date: string;
  /** Said when the kick-off is after midnight, because the match is listed under the evening before. */
  night: string | null;
  stage: string;
  sides: [MatchSide, MatchSide];
  status: string | null;
  /** The viewer's Team in it. */
  mine: string | null;
  /** The whole row for a screen reader. */
  label: string;
}

function matchStatus(
  { score, homeTeam, awayTeam, startAt, endAt }: TournamentMatch,
  { status, cancelledAt }: Pick<Tournament, "status" | "cancelledAt">,
  now: Date,
): string | null {
  if (score?.walkover) return score.homeScore === score.awayScore ? "Walkover: both Teams lose 0–3" : "Walkover";
  if (score?.shootout) return shootoutWords(score.shootout, homeTeam?.name ?? "", awayTeam?.name ?? "");
  if (score) return null;
  if (status === "CANCELLED" && cancelledAt && startAt > cancelledAt) return "Cancelled";
  return new Date(endAt) <= now ? "Waiting for the score" : null;
}

export function matchView(
  match: TournamentMatch,
  tournament: Pick<Tournament, "status" | "cancelledAt" | "matches">,
  myTeamIds: readonly string[],
  now: Date,
): MatchView {
  const side = (team: TournamentMatch["homeTeam"], source: string, goals: number | undefined): MatchSide => ({
    team,
    name: team?.name ?? sourceName(source, tournament.matches),
    goals: goals ?? null,
  });
  const sides: MatchView["sides"] = [
    side(match.homeTeam, match.home, match.score?.homeScore),
    side(match.awayTeam, match.away, match.score?.awayScore),
  ];
  const stage = stageName(match, tournament.matches);
  const when = formatClock(match.startAt);
  const date = formatDate(match.startAt);
  const night = date === eveningOf(match.startAt) ? null : `${date}, after midnight`;
  const status = matchStatus(match, tournament, now);
  const mine = myTeamIds.find((id) => id === match.homeTeam?.id || id === match.awayTeam?.id) ?? null;
  const teams = match.score
    ? sides.map(({ name, goals }) => `${name} ${goals}`).join(", ")
    : sides.map(({ name }) => name).join(" versus ");
  const label = [stage, night ?? date, when, teams, status, mine && "your match"].filter(Boolean).join(", ");
  return { when, date, night, stage, sides, status, mine, label };
}

/** One Team's row in its group's table, from place 0. */
export function standingView(
  { team, played, won, drawn, lost, goalsFor, goalsAgainst, points, byLot }: TournamentStanding,
  index: number,
  { isViewer, hasLeft }: { isViewer: boolean; hasLeft: boolean },
): { place: number; lines: string[]; label: string } {
  const place = index + 1;
  const notes = [byLot && "Place decided by lot", hasLeft && "Left the tournament"].filter((n): n is string => Boolean(n));
  return {
    place,
    lines: [
      `${played} played · ${won}-${drawn}-${lost}`,
      `${scoreWords(goalsFor, goalsAgainst)} goals (${signedChange(goalsFor - goalsAgainst)})`,
      ...notes,
    ],
    label: [
      place,
      team.name,
      isViewer && "your Team",
      `${points} ${points === 1 ? "point" : "points"}`,
      `${played} played`,
      recordWords({ wins: won, draws: drawn, losses: lost }).label,
      `${goalsFor} ${goalsFor === 1 ? "goal" : "goals"} for`,
      `${goalsAgainst} against`,
      ...notes,
    ]
      .filter(Boolean)
      .join(", "),
  };
}

const ENTRY_STATUS: Record<PlayerEntry["state"], StatusWords> = {
  ASKED: { word: "Waiting for the Host", kind: "waiting" },
  ACCEPTED: { word: "Accepted", kind: "confirmed" },
  DECLINED: { word: "Declined", kind: "closed" },
  WITHDRAWN: { word: "Withdrawn", kind: "closed" },
  REMOVED: { word: "Removed by the Host", kind: "closed" },
};

function paymentWords({ paymentStatus }: PlayerEntry, { entryFeeAmountMinor, host }: Pick<Tournament, "entryFeeAmountMinor" | "host">): string {
  if (paymentStatus === "PAID_AT_VENUE") return "Entry Fee: paid";
  if (paymentStatus === "WAIVED") return "Entry Fee: waived by the Host";
  return `Entry Fee: ${formatDzd(entryFeeAmountMinor)} to pay to ${host.displayName}`;
}

/** The Entry of one of the viewer's Teams, with its Entry Fee once accepted, or why it was removed. */
export function entryStatus(
  entry: PlayerEntry,
  terms: Pick<Tournament, "entryFeeAmountMinor" | "host">,
): StatusWords & { detail: string | null } {
  const status = ENTRY_STATUS[entry.state];
  if (entry.state === "REMOVED") return { ...status, detail: entry.removalReason && `“${entry.removalReason}”` };
  const hasFee = entry.state === "ACCEPTED" && terms.entryFeeAmountMinor > 0;
  return { ...status, detail: hasFee ? paymentWords(entry, terms) : null };
}

/** A tournament's status in a list: the viewer's Entry until the draw, then where the tournament stands. */
export function summaryStatus(
  t: Pick<TournamentSummary, "status" | "closesAt" | "endAt" | "entries">,
  now: Date,
): StatusWords {
  const phase = tournamentPhase(t, now);
  const state = (["ACCEPTED", "ASKED", "DECLINED", "REMOVED"] as const).find((s) => t.entries.some((e) => e.state === s));
  return state && (phase === "open" || phase === "draw") ? ENTRY_STATUS[state] : PHASE_STATUS[phase];
}

/** The Teams their Captain can ask for now. A Team that withdrew can ask again; a declined or removed one can't. */
export function teamsThatCanAsk<T extends Pick<TeamDetail, "id" | "status" | "city">>(
  tournament: Pick<PlayerTournament, "status" | "closesAt" | "matches" | "city" | "entries">,
  captained: readonly T[],
  now: Date,
): T[] {
  if (phaseOf(tournament, now) !== "open") return [];
  const isIn = (id: string) => tournament.entries.some((e) => e.teamId === id && e.state !== "WITHDRAWN");
  return captained.filter((team) => team.status === "ACTIVE" && team.city === tournament.city && !isIn(team.id));
}

/** What withdrawing costs the Team now. */
export function withdrawWords({
  phase,
  entry,
  teamName,
}: {
  phase: TournamentPhase;
  entry: Pick<PlayerEntry, "paymentStatus">;
  teamName: string;
}): string {
  const cost =
    phase === "open"
      ? "It costs nothing before the draw. You can ask again while entries are open."
      : phase === "draw"
        ? `It costs nothing before the draw, but entries have closed: ${teamName} can't ask again.`
        : `The draw has been made. Every match ${teamName} has left becomes a 3–0 Walkover for its opponent, and withdrawing counts as one late cancellation, which lowers its reliability.`;
  return entry.paymentStatus === "PAID_AT_VENUE"
    ? `${cost} The Entry Fee is marked as paid. A refund is between you and the Host.`
    : cost;
}
