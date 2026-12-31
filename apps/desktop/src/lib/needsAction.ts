import type { HostedTournament, Tournament, TournamentEntry, TournamentMatch, TournamentProposal, ViewerActionQueueItem, ViewerActionQueueResponse } from "@footconnect/shared";
import { ALGIERS_TIMEZONE, formatAlgiersLongDate, formatAlgiersTime } from "./formatTime";
import { canEnterScore } from "./tournamentMatches";
import { proposalsToAnswer } from "./tournamentProposals";
import { canDraw, drawDeadline, ownerActions, sortEntries, tournamentPhase } from "./tournaments";

/** The action types the Pitch Owner acts on from Today. */
export type OwnerActionType = Extract<ViewerActionQueueItem["type"], "OWNER_CONFIRMATION" | "OWNER_REPORT" | "OWNER_SCORE">;
export type OwnerActionItem = ViewerActionQueueItem & { type: OwnerActionType };

const OWNER_ACTION_TYPES: readonly OwnerActionType[] = ["OWNER_CONFIRMATION", "OWNER_REPORT", "OWNER_SCORE"];

const isOwnerAction = (item: ViewerActionQueueItem): item is OwnerActionItem =>
  (OWNER_ACTION_TYPES as readonly string[]).includes(item.type);

/** A tournament that may need something from the owner. */
export interface TournamentToAnswer {
  tournament: HostedTournament;
  /** Its Teams, while some wait for an answer. */
  entries: TournamentEntry[];
  /** With its matches, while some miss a score. */
  detail: Tournament | null;
}

/** A Team waiting for an answer until entries close. */
export interface EntryActionItem {
  id: string;
  type: "TOURNAMENT_ENTRY";
  deadline: string;
  tournament: HostedTournament;
  entry: TournamentEntry;
}
/** A draw to make, or too few Teams for one, once entries have closed. */
export interface DrawActionItem {
  id: string;
  type: "TOURNAMENT_DRAW";
  deadline: string;
  tournament: HostedTournament;
}
/** A match that has ended without a score. */
export interface TournamentScoreActionItem {
  id: string;
  type: "TOURNAMENT_SCORE";
  deadline: string | null;
  tournament: Tournament;
  match: TournamentMatch;
}
/** A Player who wants to host a tournament on the owner's Pitches. */
export interface ProposalActionItem {
  id: string;
  type: "TOURNAMENT_PROPOSAL";
  deadline: string | null;
  proposal: TournamentProposal;
}
export type NeedsActionItem = OwnerActionItem | ProposalActionItem | EntryActionItem | DrawActionItem | TournamentScoreActionItem;

/** What Needs your action is worked out from, as the API sent it. */
export interface NeedsActionData {
  queue: ViewerActionQueueResponse | undefined;
  tournaments: readonly TournamentToAnswer[];
  proposals: readonly TournamentProposal[];
}

export interface NeedsActionSummary {
  items: NeedsActionItem[];
  total: number;
  counts: { confirmations: number; reports: number; scores: number };
}

const deadlineTime = (item: NeedsActionItem) => (item.deadline ? new Date(item.deadline).getTime() : Number.POSITIVE_INFINITY);

/** What the owner has to do for one tournament: answer the Teams until entries close, then the draw, then the scores. */
const tournamentItems = (toAnswer: TournamentToAnswer, now: Date): NeedsActionItem[] => [...beforeTheDraw(toAnswer, now), ...scoresToEnter(toAnswer, now)];

const scoresToEnter = ({ detail }: TournamentToAnswer, now: Date): TournamentScoreActionItem[] =>
  (detail?.matches ?? [])
    .filter((match) => canEnterScore(match, now))
    .map((match) => ({ id: match.id, type: "TOURNAMENT_SCORE", deadline: match.missingScore?.by ?? null, tournament: detail!, match }));

function beforeTheDraw({ tournament, entries }: TournamentToAnswer, now: Date): NeedsActionItem[] {
  // A Player who hosts does this in the app.
  if (!ownerActions(tournament).has("draw")) return [];
  switch (tournamentPhase(tournament, now)) {
    case "open":
      return sortEntries(entries).waiting.map((entry) => ({ id: entry.id, type: "TOURNAMENT_ENTRY", deadline: tournament.closesAt, tournament, entry }));
    case "draw":
      return [{ id: tournament.id, type: "TOURNAMENT_DRAW", deadline: drawDeadline(tournament.closesAt), tournament }];
    default:
      return [];
  }
}

/** What Today's needs-your-action panel shows: earliest deadline first, undated last. */
export function summarizeNeedsAction({ queue, tournaments, proposals }: NeedsActionData, now: Date): NeedsActionSummary {
  const toAnswer = proposalsToAnswer(proposals).map((proposal): ProposalActionItem => ({ id: proposal.id, type: "TOURNAMENT_PROPOSAL", deadline: proposal.respondBy, proposal }));
  const items = [...(queue?.items ?? []).filter(isOwnerAction), ...toAnswer, ...tournaments.flatMap((t) => tournamentItems(t, now))].sort(
    (a, b) => deadlineTime(a) - deadlineTime(b),
  );
  const count = (type: OwnerActionType) => items.filter((i) => i.type === type).length;
  return {
    items,
    total: items.length,
    counts: { confirmations: count("OWNER_CONFIRMATION"), reports: count("OWNER_REPORT"), scores: count("OWNER_SCORE") },
  };
}

const VERBS: Record<OwnerActionType, "Answer the request" | "Report the outcome" | "Submit your score"> = {
  OWNER_CONFIRMATION: "Answer the request",
  OWNER_REPORT: "Report the outcome",
  OWNER_SCORE: "Submit your score",
};

/** One verb for what the owner must do, and the match it is about. */
export function actionCopy(item: OwnerActionItem): { verb: (typeof VERBS)[OwnerActionType]; detail: string } {
  const match =
    item.challengerTeamName && item.opponentTeamName ? `${item.challengerTeamName} v ${item.opponentTeamName}` : null;
  const detail = match ? [match, item.pitchName].filter(Boolean).join(", ") : item.title;
  return { verb: VERBS[item.type], detail };
}

/** What to do about a tournament whose entries have closed, and where it stands. */
export function drawCopy(tournament: Pick<HostedTournament, "name" | "accepted" | "places">): { verb: string; detail: string } {
  return {
    verb: canDraw(tournament) ? "Make the draw" : "Too few Teams for the draw",
    detail: `${tournament.name}, ${tournament.accepted} of ${tournament.places} Teams`,
  };
}

const algiersDayKey = new Intl.DateTimeFormat("en-CA", { timeZone: ALGIERS_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const DAY_MS = 24 * 60 * 60_000;

/** When an action is due, from the API's deadline. Urgent under an hour, or once overdue. */
export function dueLabel(deadlineIso: string, now: Date): { text: string; urgent: boolean } {
  const deadline = new Date(deadlineIso);
  const diffMs = deadline.getTime() - now.getTime();
  const sameDay = algiersDayKey.format(deadline) === algiersDayKey.format(now);
  const time = formatAlgiersTime(deadline);

  if (diffMs <= 0) {
    return { text: `Overdue since ${sameDay ? time : formatAlgiersLongDate(deadline)}`, urgent: true };
  }
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) {
    const text = minutes === 0 ? "Due in less than a minute" : `Due in ${minutes} minute${minutes === 1 ? "" : "s"}`;
    return { text, urgent: true };
  }
  if (sameDay) return { text: `Due today at ${time}`, urgent: false };
  if (algiersDayKey.format(deadline) === algiersDayKey.format(new Date(now.getTime() + DAY_MS))) {
    return { text: `Due tomorrow at ${time}`, urgent: false };
  }
  return { text: `Due ${formatAlgiersLongDate(deadline)} at ${time}`, urgent: false };
}
