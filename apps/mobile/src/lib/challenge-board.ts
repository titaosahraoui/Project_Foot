import type { RecommendedTeamSummary } from "@footconnect/shared";
import { level } from "./strength-words";

/**
 * The rules behind Play's Challenges panel and the Challenge page (Versus): the order of a list,
 * the docked action for each state, the Versus tags and gap, and the "Challenge accepted" moment.
 */

interface Orderable {
  status: string;
  startAt: string;
  responseDeadline: string;
}

/** 0: waiting for an answer, 1: accepted and still to be played, 2: everything earlier. */
function group(c: Orderable, nowMs: number): 0 | 1 | 2 {
  if (c.status === "PENDING" && Date.parse(c.responseDeadline) > nowMs) return 0;
  if (c.status === "ACCEPTED" && Date.parse(c.startAt) > nowMs) return 1;
  return 2;
}

/**
 * A list of challenges as Play shows it: waiting for an answer first (soonest deadline first),
 * then upcoming accepted challenges by kick-off, then earlier ones, newest kick-off first. An
 * accepted challenge keeps ACCEPTED after its match, so "earlier" goes by kick-off, not status.
 */
export function orderChallenges<T extends Orderable>(items: readonly T[], now: Date): T[] {
  const nowMs = now.getTime();
  return [...items].sort((a, b) => {
    const ga = group(a, nowMs);
    const gb = group(b, nowMs);
    if (ga !== gb) return ga - gb;
    if (ga === 0) return Date.parse(a.responseDeadline) - Date.parse(b.responseDeadline);
    if (ga === 1) return Date.parse(a.startAt) - Date.parse(b.startAt);
    return Date.parse(b.startAt) - Date.parse(a.startAt);
  });
}

/** The docked lime action: Accept, Book a Pitch or Book again. */
export type DockLime = "accept" | "book" | "book-again";
export type DockOutline = "decline" | "cancel";

export interface ChallengeDock {
  lime: DockLime | null;
  outlines: DockOutline[];
}

/**
 * What the Challenge page docks above the tab bar: the one lime button (Accept while it waits for
 * your answer, then Book a Pitch or Book again when the Booking is yours to make) and Decline and
 * Cancel challenge as outline buttons. `availableActions` is the API's; `booking` is the Booking
 * area's own actions (from `presentBookingArea`).
 */
export function challengeDock({
  availableActions,
  booking,
}: {
  availableActions: readonly ("ACCEPT" | "DECLINE" | "CANCEL")[];
  booking: { book: boolean; bookAgain: boolean };
}): ChallengeDock {
  const lime: DockLime | null = availableActions.includes("ACCEPT")
    ? "accept"
    : booking.bookAgain
      ? "book-again"
      : booking.book
        ? "book"
        : null;
  const outlines: DockOutline[] = [];
  if (availableActions.includes("DECLINE")) outlines.push("decline");
  if (availableActions.includes("CANCEL")) outlines.push("cancel");
  return { lime, outlines };
}

type VersusTeam = Pick<RecommendedTeamSummary, "name" | "elo" | "strength">;

/** The other Team against yours: "El Biar Sporting is 40 stronger than you", or "Level on Strength". */
function versusGap(mine: VersusTeam, theirs: VersusTeam): string {
  const { value, unit } = level(theirs);
  const diff = value - level(mine).value;
  if (diff === 0) return `Level on ${unit}`;
  const words =
    unit === "Strength"
      ? `${Math.abs(diff)} ${diff > 0 ? "stronger" : "weaker"} than you`
      : `${Math.abs(diff)} Elo ${diff > 0 ? "above" : "below"} you`;
  return `${theirs.name} is ${words}`;
}

/**
 * The Versus hero's words: each crest's tag (You, Challenger or Opponent) and the gap from your
 * side. Both Teams' Strength is for the challenge's Format.
 */
export function versus(
  c: { challengerTeam: VersusTeam; opponentTeam: VersusTeam },
  side: "received" | "sent",
): { challengerTag: string; opponentTag: string; gap: string } {
  const mine = side === "sent" ? c.challengerTeam : c.opponentTeam;
  const theirs = side === "sent" ? c.opponentTeam : c.challengerTeam;
  return {
    challengerTag: side === "sent" ? "You" : "Challenger",
    opponentTag: side === "received" ? "You" : "Opponent",
    gap: versusGap(mine, theirs),
  };
}
