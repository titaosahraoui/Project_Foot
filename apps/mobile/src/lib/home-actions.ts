import type { ViewerActionQueueItem } from "@footconnect/shared";
import { formatDue } from "./time-words";

/** Where an action opens. */
export type ActionTarget =
  | { screen: "ChallengeDetail"; challengeId: string }
  | { screen: "ChoosePitch"; challengeId: string }
  | { screen: "MatchDetail"; matchId: string }
  | { screen: "OutcomeReview"; outcomeId: string; bookingId?: string }
  | { screen: "Notifications" };

/** One line of Home's "Needs your action". */
export interface HomeAction {
  id: string;
  /** The row's title, and the label of the first action's button. */
  verb: string;
  subject: string;
  /** formatDue(deadline, now).text */
  due?: string;
  /** Set only when the viewer captains more than one Team. */
  team?: string;
  challengeId?: string;
  deadline?: string;
  target: ActionTarget;
}

type Words = Pick<HomeAction, "verb" | "subject" | "target">;

const NOTIFICATIONS: ActionTarget = { screen: "Notifications" };

/** The words and destination for each kind the app knows. Anything else reads as the API wrote it. */
function wordsFor(item: ViewerActionQueueItem): Words {
  const fallback: Words = { verb: item.title, subject: item.description ?? "", target: NOTIFICATIONS };
  const opponent = item.opponentTeamName ?? "";
  const pairing = `${item.teamName ?? ""} v ${opponent}`;
  switch (item.type) {
    case "CAPTAIN_ANSWER":
      return item.challengeId
        ? { verb: "Answer a challenge", subject: `From ${opponent}`, target: { screen: "ChallengeDetail", challengeId: item.challengeId } }
        : fallback;
    case "CAPTAIN_BOOK":
      return item.challengeId
        ? {
            verb: "Book a Pitch",
            subject: `${opponent} accepted your challenge`,
            target: { screen: "ChoosePitch", challengeId: item.challengeId },
          }
        : fallback;
    case "CAPTAIN_BOOK_AGAIN":
      return item.challengeId
        ? {
            verb: "Book again",
            subject: `No Pitch is booked yet for the match with ${opponent}`,
            target: { screen: "ChoosePitch", challengeId: item.challengeId },
          }
        : fallback;
    case "CAPTAIN_SCORE":
      return item.matchId
        ? { verb: "Submit the score", subject: pairing, target: { screen: "MatchDetail", matchId: item.matchId } }
        : fallback;
    case "CAPTAIN_MAJORITY":
      return item.matchId
        ? { verb: "Review the agreed score", subject: pairing, target: { screen: "MatchDetail", matchId: item.matchId } }
        : fallback;
    case "CAPTAIN_REVIEW":
      return item.outcomeId
        ? {
            verb: "Review a Booking outcome",
            subject: `${item.challengerTeamName ?? ""} v ${opponent}`,
            target: { screen: "OutcomeReview", outcomeId: item.outcomeId, bookingId: item.bookingId },
          }
        : fallback;
    default:
      return fallback;
  }
}

function deadlineMs(item: ViewerActionQueueItem): number {
  return item.deadline ? Date.parse(item.deadline) : Number.POSITIVE_INFINITY;
}

/**
 * The viewer's actions, earliest deadline first, with those without a deadline last.
 * An item whose deadline is at or before `now` is dropped, so an action never fails
 * because its deadline passed while the screen was open.
 */
export function presentActions(
  items: readonly ViewerActionQueueItem[],
  ctx: { now: Date; captainTeamCount: number },
): HomeAction[] {
  const nowMs = ctx.now.getTime();
  return items
    .filter((item) => deadlineMs(item) > nowMs)
    .sort((a, b) => deadlineMs(a) - deadlineMs(b))
    .map((item) => {
      const action: HomeAction = { id: item.id, ...wordsFor(item) };
      if (item.deadline) {
        action.due = formatDue(item.deadline, ctx.now).text;
        action.deadline = item.deadline;
      }
      if (ctx.captainTeamCount > 1 && item.teamName) action.team = item.teamName;
      if (item.challengeId) action.challengeId = item.challengeId;
      return action;
    });
}

/** One card in Home's actions deck. */
export type DeckCard =
  | { kind: "action"; action: HomeAction; primary: boolean }
  | { kind: "unknown"; action: HomeAction }
  | { kind: "find-opponent" };

/**
 * Home's deck of cards. The first card holds the screen's one lime button: it is the first action
 * the app knows, moved to the front; the rest keep `actions`' order. A kind the app doesn't know is
 * a plain card that opens Notifications. With nothing due, the deck holds "Find an opponent".
 */
export function actionDeck(actions: readonly HomeAction[]): DeckCard[] {
  if (actions.length === 0) return [{ kind: "find-opponent" }];
  const lead = actions.find((a) => a.target.screen !== "Notifications");
  const cards: DeckCard[] = lead ? [{ kind: "action", action: lead, primary: true }] : [];
  for (const action of actions) {
    if (action === lead) continue;
    cards.push(action.target.screen === "Notifications" ? { kind: "unknown", action } : { kind: "action", action, primary: false });
  }
  return cards;
}
