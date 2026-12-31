import type { MatchDetail, MatchResultViewerState } from "@footconnect/shared";
import { deadlineCountdown } from "./countdown";
import { eloChangeWords, scoreWords, toIso, type MatchPageView } from "./match-page";
import { matchChangeWords } from "./player-elo-words";
import { formatClock, formatDay } from "./time-words";

type Side = "home" | "away";

/**
 * The score sheet's read-back, said before Submit the score: the winner with their goals first,
 * "Atlas Hydra FC win 3–1", or "Atlas Hydra FC and Casbah United draw 2–2".
 */
export function scoreReadBack({
  home,
  away,
  homeScore,
  awayScore,
}: {
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
}): string {
  if (homeScore === awayScore) return `${home} and ${away} draw ${scoreWords(homeScore, awayScore)}`;
  if (homeScore > awayScore) return `${home} win ${scoreWords(homeScore, awayScore)}`;
  return `${away} win ${scoreWords(awayScore, homeScore)}`;
}

export interface MatchDock {
  /** The screen's one lime button. */
  lime: "lineup" | "score" | null;
  /** An outline button: Dispute is never lime. */
  outline: "dispute" | "directions" | "challenge" | null;
}

/**
 * What the Match page docks above the tab bar: the state's one action. Set lineup or Submit the
 * score in lime, Dispute or Open the challenge as an outline button, and Directions before
 * kick-off when there is nothing else to do. A cancelled match opens its challenge only once the
 * Booking has named it.
 */
export function matchDock(view: MatchPageView, { canOpenChallenge }: { canOpenChallenge: boolean }): MatchDock {
  const action = view.primary?.action;
  if (action === "lineup" || action === "score") return { lime: action, outline: null };
  if (action === "dispute") return { lime: null, outline: "dispute" };
  if (action === "challenge") return { lime: null, outline: canOpenChallenge ? "challenge" : null };
  if (view.state === "upcoming") return { lime: null, outline: "directions" };
  return { lime: null, outline: null };
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Time to kick-off, short for the hero and spelt out for screen readers: "in 1d 2h", "in 1 day 2 hours". */
function untilWords(ms: number): { short: string; spoken: string } {
  if (ms >= DAY_MS) {
    const d = Math.floor(ms / DAY_MS);
    const h = Math.floor((ms % DAY_MS) / HOUR_MS);
    return { short: `in ${d}d ${h}h`, spoken: `in ${plural(d, "day")} ${plural(h, "hour")}` };
  }
  if (ms >= HOUR_MS) {
    const h = Math.floor(ms / HOUR_MS);
    const m = Math.floor((ms % HOUR_MS) / MINUTE_MS);
    return { short: `in ${h}h ${m}m`, spoken: `in ${plural(h, "hour")} ${plural(m, "minute")}` };
  }
  const m = Math.max(1, Math.ceil(ms / MINUTE_MS));
  return { short: `in ${m}m`, spoken: `in ${plural(m, "minute")}` };
}

/** What sits between the crests. */
export type HeroCentre =
  | { kind: "clock"; clock: string; day: string; until: string | null; untilSpoken: string | null }
  | { kind: "live" }
  | { kind: "dashes" }
  /** `caption` is "Full time", or the shootout: "3–4 on penalties", home first like the score. */
  | { kind: "score"; home: number; away: number; caption: string };

/** The one deadline that drains under the hero. */
export interface HeroCountdown {
  remainingMs: number;
  totalMs: number;
  /** "Lineup locks in 5 h 10 min", "Dispute within 23 h 10 min". */
  label: string;
  /** The Captain's line under it; null for a Player. */
  line: string | null;
}

export interface ResultCard {
  /** The word carries the result, not the colour. */
  outcome: "WIN" | "DRAW" | "LOSS";
  /** The viewer's Team's Elo, counted up from before to after, then the change with its sign. */
  elo: { before: number; after: number; change: string } | null;
  /** What the match did to the viewer's own Elo: "You +14". Null when they weren't rated. */
  player: string | null;
}

export interface MatchHero {
  tags: { home: string; away: string };
  centre: HeroCentre;
  /**
   * Before kick-off, "Lineup locks in", draining from the Booking to the lineup deadline. After a
   * tournament match, the time left to dispute the Pitch Owner's score.
   */
  countdown: HeroCountdown | null;
  /** A verified match's result from the viewer's side. */
  result: ResultCard | null;
}

/**
 * The Scoreboard hero: each crest's tag (You, Home or Away) and what sits between them, from the
 * page's state. Before kick-off, the kick-off clock with the time to go.
 */
export function matchHero(input: {
  match: MatchDetail;
  view: MatchPageView;
  result: MatchResultViewerState | null;
  viewerSide: Side | null;
  viewerIsCaptain: boolean;
  now: Date;
}): MatchHero {
  const { match, viewerSide, now } = input;
  const tags = { home: viewerSide === "home" ? "You" : "Home", away: viewerSide === "away" ? "You" : "Away" };
  return { tags, centre: heroCentre(input), countdown: disputeCountdown(input) ?? lineupLock(input), result: resultCard(input) };
}

/** For a Captain who can dispute the Pitch Owner's score of a tournament match. */
function disputeCountdown({
  match,
  view,
  result,
  now,
}: {
  match: MatchDetail;
  view: MatchPageView;
  result: MatchResultViewerState | null;
  now: Date;
}): HeroCountdown | null {
  const window = result?.consensusWindow;
  if (!match.tournament || view.primary?.action !== "dispute" || !window) return null;
  const { remainingMs, totalMs, left } = deadlineCountdown({ fromIso: toIso(window.opensAt), deadlineIso: toIso(window.closesAt), now });
  return left ? { remainingMs, totalMs, label: `Dispute within ${left}`, line: null } : null;
}

function lineupLock({
  match,
  view,
  viewerIsCaptain,
  now,
}: {
  match: MatchDetail;
  view: MatchPageView;
  viewerIsCaptain: boolean;
  now: Date;
}): HeroCountdown | null {
  const deadline = match.viewerActions.lineupDeadline;
  if (view.state !== "upcoming" || !deadline) return null;
  const countdown = deadlineCountdown({ fromIso: match.createdAt, deadlineIso: deadline, now });
  if (!countdown.left) return null;
  return {
    remainingMs: countdown.remainingMs,
    totalMs: countdown.totalMs,
    label: `Lineup locks in ${countdown.left}`,
    line: viewerIsCaptain ? "Your Lineup is what counts your Players' Appearances." : null,
  };
}

function resultCard({
  match,
  view,
  result,
  viewerSide,
}: {
  match: MatchDetail;
  view: MatchPageView;
  result: MatchResultViewerState | null;
  viewerSide: Side | null;
}): ResultCard | null {
  const final = result?.result;
  if (view.state !== "verified" || !final || !viewerSide) return null;
  const mine = viewerSide === "home" ? final.homeScore : final.awayScore;
  const theirs = viewerSide === "home" ? final.awayScore : final.homeScore;
  const outcome = mine > theirs ? "WIN" : mine < theirs ? "LOSS" : "DRAW";
  const team = viewerSide === "home" ? match.homeTeam : match.awayTeam;
  const { ratingBefore: before, ratingAfter: after, ratingChange: change } = team;
  const elo =
    before !== undefined && after !== undefined && change !== undefined
      ? { before, after, change: eloChangeWords(change) }
      : null;
  return { outcome, elo, player: matchChangeWords(match.viewerPlayerRating) };
}

function scoreCentre(score: { homeScore: number; awayScore: number }, { shootout }: MatchResultViewerState): HeroCentre {
  const caption = shootout ? `${scoreWords(shootout.homeScore, shootout.awayScore)} on penalties` : "Full time";
  return { kind: "score", home: score.homeScore, away: score.awayScore, caption };
}

function heroCentre({
  match,
  view,
  result,
  now,
}: {
  match: MatchDetail;
  view: MatchPageView;
  result: MatchResultViewerState | null;
  now: Date;
}): HeroCentre {
  switch (view.state) {
    case "playing":
      return { kind: "live" };
    case "verified": {
      const final = result?.result;
      return final ? scoreCentre(final, result) : { kind: "dashes" };
    }
    case "score-due":
    case "waiting":
    case "majority":
    case "disputed": {
      // Nobody hides the score of a tournament match: the Pitch Owner's counts at once.
      const entered = match.tournament && result?.consensusWindow;
      return entered
        ? scoreCentre({ homeScore: entered.proposedHomeScore, awayScore: entered.proposedAwayScore }, result)
        : { kind: "dashes" };
    }
    case "upcoming":
    case "cancelled":
    case "no-show": {
      // Only a match still to come counts down to its kick-off.
      const toGo = Date.parse(match.startAt) - now.getTime();
      const until = view.state === "upcoming" && toGo > 0 ? untilWords(toGo) : null;
      return {
        kind: "clock",
        clock: formatClock(match.startAt),
        day: formatDay(match.startAt, now),
        until: until?.short ?? null,
        untilSpoken: until?.spoken ?? null,
      };
    }
  }
}
