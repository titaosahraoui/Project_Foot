import type { TournamentStatus } from "./tournament";
import type { TournamentProposalStatus } from "./tournament-proposal";

/** What someone can do with a tournament, from the proposal to the end. */
export type TournamentAction =
  // While it is a proposal.
  | "declineProposal"
  | "offer"
  | "withdrawOffer"
  | "refuse"
  | "confirm"
  // Once it has opened.
  | "edit"
  | "answerTeams"
  | "markEntryFees"
  | "removeTeams"
  | "draw"
  | "cancel"
  | "moveMatches"
  | "enterScores"
  | "markPrice";

export type TournamentState = TournamentStatus | Exclude<TournamentProposalStatus, "CONFIRMED">;

interface People {
  hostId: string;
  pitchOwnerId: string;
}

/**
 * The Host brings the Teams and makes the Draw. The Pitch Owner has the schedule, and from the Draw
 * on everything that decides the tournament, because the Host's own Team can be in it (Spec 27).
 */
const RIGHTS: Readonly<
  Record<TournamentState, { host: readonly TournamentAction[]; pitchOwner: readonly TournamentAction[] }>
> = {
  PROPOSED: { host: ["refuse"], pitchOwner: ["declineProposal", "offer"] },
  OFFERED: { host: ["refuse", "confirm"], pitchOwner: ["withdrawOffer"] },
  DECLINED: { host: [], pitchOwner: [] },
  REFUSED: { host: [], pitchOwner: [] },
  EXPIRED: { host: [], pitchOwner: [] },
  OPEN: {
    host: ["edit", "answerTeams", "markEntryFees", "removeTeams", "draw", "cancel"],
    pitchOwner: ["cancel", "moveMatches", "markPrice"],
  },
  DRAWN: {
    host: ["edit", "markEntryFees"],
    pitchOwner: ["removeTeams", "cancel", "moveMatches", "enterScores", "markPrice"],
  },
  // A match that was played still gets its score, and what was paid can be paid back.
  CANCELLED: { host: ["markEntryFees"], pitchOwner: ["enterScores", "markPrice"] },
};

function rightsIn(state: TournamentState, { hostId, pitchOwnerId }: People, userId: string): TournamentAction[] {
  const { host, pitchOwner } = RIGHTS[state];
  return [...(userId === hostId ? host : []), ...(userId === pitchOwnerId ? pitchOwner : [])];
}

/** What this person can do with the tournament now. Both apps show their buttons by it, and the API checks it. */
export const tournamentActions = (
  tournament: People & { status: TournamentState },
  userId: string,
): ReadonlySet<TournamentAction> => new Set(rightsIn(tournament.status, tournament, userId));

/** Whether an action is up to this person in some state, so that it can only be too early or too late for it. */
export const isEverUpTo = (tournament: People, userId: string, action: TournamentAction): boolean =>
  (Object.keys(RIGHTS) as TournamentState[]).some((state) => rightsIn(state, tournament, userId).includes(action));
