import type { MatchFormat, MatchReply, MatchReplyAnswer, MatchReplyCounts, MatchSummary, MatchTeamReplies, ViewerMatchReplies } from "@footconnect/shared";
import { FORMAT_LABEL } from "./booking-flow";
import { FORMATIONS, type LineupDraft } from "./lineup";

/**
 * Replies in the app: when they show, what they look like while an answer is still being saved, and
 * their words. No React and no API calls.
 */

/** An answer on its way to the API. */
export interface ReplyChange {
  teamId: string;
  /** Whose Reply it is. */
  userId: string;
  /** Who gave it: the Player, or their Captain. */
  actorId: string;
  answer: MatchReplyAnswer;
  at: string;
}

type RepliesMatch = Pick<MatchSummary, "status" | "startAt" | "viewerReplies">;

/** A match takes Replies until kick-off. After that they can only be read. */
export function takesReplies(match: Pick<RepliesMatch, "status" | "startAt">, now: Date): boolean {
  return match.status === "SCHEDULED" && now.getTime() < Date.parse(match.startAt);
}

/**
 * The viewer's Teams whose Replies the match page shows: none from an API without Replies, or for a
 * match that wasn't played. After kick-off, only a Team where somebody answered.
 */
export function whosComing(match: RepliesMatch, now: Date): ViewerMatchReplies[] {
  const teams = match.viewerReplies ?? [];
  if (takesReplies(match, now)) return teams;
  if (match.status === "CANCELLED" || match.status === "NO_SHOW") return [];
  return teams.filter(({ counts }) => counts.in + counts.out > 0);
}

/** A Player's Reply for a Team once `changes` are saved, by the API's own rules. */
function replyAfter(saved: MatchReply | null, changes: ReplyChange[], teamId: string, userId: string): MatchReply | null {
  return changes.reduce<MatchReply | null>((reply, change) => {
    if (change.userId !== userId) return reply;
    if (change.teamId === teamId) {
      return { answer: change.answer, setByCaptain: change.actorId !== userId, updatedAt: change.at };
    }
    // In for one Team is Out for the other, and that Out is the Player's own.
    return change.answer === "IN" && reply?.answer !== "OUT" ? { answer: "OUT", setByCaptain: false, updatedAt: change.at } : reply;
  }, saved);
}

/** The viewer's own Replies once `changes` are saved. The counts stay the API's. */
export function viewerRepliesAfter(replies: ViewerMatchReplies[], changes: ReplyChange[], viewerId: string): ViewerMatchReplies[] {
  return replies.map((entry) => ({ ...entry, reply: replyAfter(entry.reply, changes, entry.teamId, viewerId) }));
}

/** A Team's Replies and counts once `changes` are saved. */
export function teamRepliesAfter(team: MatchTeamReplies, changes: ReplyChange[]): MatchTeamReplies {
  const players = team.players.map((player) => ({ ...player, reply: replyAfter(player.reply, changes, team.teamId, player.userId) }));
  const count = (answer: MatchReplyAnswer | undefined) => players.filter((player) => player.reply?.answer === answer).length;
  return { ...team, players, counts: { in: count("IN"), out: count("OUT"), noReply: count(undefined) } };
}

/** Each Player's answer by user id, or null when their Team has no Replies: an API without them. */
export type AnswersByPlayer = ReadonlyMap<string, MatchReplyAnswer | null> | null;

const LINEUP_ORDER: (MatchReplyAnswer | null)[] = ["IN", null, "OUT"];

/** The Players to choose from for the match's Lineup: In first, Out last, otherwise in the order given. */
export function byReply<T extends { userId: string }>(members: readonly T[], answers: AnswersByPlayer): T[] {
  const place = (member: T) => LINEUP_ORDER.indexOf(answers?.get(member.userId) ?? null);
  return [...members].sort((a, b) => place(a) - place(b));
}

/** The Lineup the Captain starts from: `slots` without the Players who are Out or have left the Team. */
export function startingDraft(
  slots: readonly { positionCode: string; userId: string }[],
  members: readonly { userId: string }[],
  answers: AnswersByPlayer,
): Map<string, string> {
  const playing = new Set(members.map((m) => m.userId).filter((userId) => answers?.get(userId) !== "OUT"));
  return new Map(slots.filter((s) => playing.has(s.userId)).map((s) => [s.positionCode, s.userId]));
}

/** The Players chosen for the Lineup who are Out. */
export function playersOut<T extends { userId: string }>(draft: LineupDraft, members: readonly T[], answers: AnswersByPlayer): T[] {
  const chosen = new Set(draft.values());
  return members.filter((m) => chosen.has(m.userId) && answers?.get(m.userId) === "OUT");
}

/** "Yacine B. and Karim T. said Out". */
export function keepOutWords(names: string[]): string {
  const last = names[names.length - 1];
  return `${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${last}` : last} said Out`;
}

/** "In", "Out" or "No reply". */
export function replyWord(answer: MatchReplyAnswer | null): string {
  return answer === "IN" ? "In" : answer === "OUT" ? "Out" : "No reply";
}

/** "5 in · 1 out · 2 no reply". */
export function replyCountsWords(counts: MatchReplyCounts): string {
  return `${counts.in} in · ${counts.out} out · ${counts.noReply} no reply`;
}

const NUMBER_WORDS = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven"];

/** "One short for 5v5" while fewer Players are In than the Format needs, otherwise null. */
export function shortWords(playersIn: number, format: MatchFormat): string | null {
  const short = FORMATIONS[format].playerCount - playersIn;
  return short > 0 ? `${NUMBER_WORDS[short - 1]} short for ${FORMAT_LABEL[format]}` : null;
}
