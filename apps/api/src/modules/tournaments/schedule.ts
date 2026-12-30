import type { TournamentPlaces } from "@footconnect/shared";
import { addDays, dayOf, startOfDay } from "../../lib/algiers-day";
import { matchesFor, type MatchPlan } from "./tournament-matches";

const MINUTE_MS = 60 * 1000;
/** A match that starts after midnight and before this hour counts with the evening before. */
const DAY_STARTS_AT_MINUTE = 6 * 60;

export interface ScheduledMatch extends MatchPlan {
  pitchId: string;
  startAt: Date;
  endAt: Date;
}

export interface ScheduleRequest {
  places: TournamentPlaces;
  durationMinutes: number;
  pitches: { id: string; bufferMinutes: number }[];
  days: string[];
  /** In Algiers, from midnight. An end at or before the start is on the next day. */
  startMinute: number;
  endMinute: number;
  /** No match starts before it. */
  notBefore: Date;
  isFree: (pitchId: string, startAt: Date, endAt: Date) => boolean;
}

export const addMinutes = (time: Date, minutes: number) => new Date(time.getTime() + minutes * MINUTE_MS);
/** The day a match counts for: until 06:00, that is the evening before. */
export const matchDay = (startAt: Date) => dayOf(addMinutes(startAt, -DAY_STARTS_AT_MINUTE));
/** From the first match to the last. One that runs past 06:00 also takes the day that starts then. */
function daysOf(matches: { startAt: Date; endAt: Date }[]): { first: string; last: string } {
  const starts = matches.map((match) => match.startAt.getTime());
  const ends = matches.map((match) => match.endAt.getTime());
  return { first: matchDay(new Date(Math.min(...starts))), last: matchDay(new Date(Math.max(...ends) - 1)) };
}
/** Whether two tournaments, given by their matches, are too close for one Team to enter both. */
export function haveDaysInCommon(
  matches: { startAt: Date; endAt: Date }[],
  others: { startAt: Date; endAt: Date }[],
): boolean {
  const [a, b] = [daysOf(matches), daysOf(others)];
  return a.first <= b.last && b.first <= a.last;
}
/** A match can run past the hour a day starts at, so `earlier` must be over too. */
const isOnLaterDay = (later: ScheduledMatch, earlier: ScheduledMatch) =>
  matchDay(later.startAt) > matchDay(earlier.startAt) && later.startAt >= earlier.endAt;
const teamInBoth = (a: MatchPlan, b: MatchPlan) => [a.home, a.away].find((team) => team === b.home || team === b.away);

/** Every free time for a match on the Pitches, one after another with the Buffer between them, in order. */
function findTimes({ durationMinutes, pitches, days, startMinute, endMinute, notBefore, isFree }: ScheduleRequest) {
  const times = pitches.flatMap(({ id: pitchId, bufferMinutes }) => {
    const free: Pick<ScheduledMatch, "pitchId" | "startAt" | "endAt">[] = [];
    let from = notBefore;
    for (const day of [...new Set(days)].sort()) {
      const closes = addMinutes(startOfDay(endMinute > startMinute ? day : addDays(day, 1)), endMinute);
      for (let startAt = addMinutes(startOfDay(day), startMinute); ; startAt = addMinutes(startAt, 30)) {
        const endAt = addMinutes(startAt, durationMinutes);
        if (endAt > closes) break;
        if (startAt < from || !isFree(pitchId, startAt, endAt)) continue;
        free.push({ pitchId, startAt, endAt });
        from = addMinutes(endAt, bufferMinutes);
      }
    }
    return free;
  });
  return times.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
}

/**
 * The group matches for a day with room for so many. A group plays matches of one round a day,
 * because any two of its rounds share a Team. So a day first takes the rounds it can finish: a
 * round left half played costs that group another day.
 */
function groupMatchesOn(left: MatchPlan[], room: number): MatchPlan[] {
  const today: MatchPlan[] = [];
  while (today.length < room) {
    const roomLeft = room - today.length;
    const [next] = left
      .filter((match) => !today.some((m) => m.group === match.group))
      .map((match) => {
        const group = left.filter((m) => m.group === match.group);
        const round = group.filter((m) => m === match || !teamInBoth(m, match));
        return { round, finishes: round.length <= roomLeft ? round.length : 0, groupLeft: group.length };
      })
      .sort((a, b) => b.finishes - a.finishes || b.groupLeft - a.groupLeft);
    if (!next) break;
    today.push(...next.round.slice(0, roomLeft));
  }
  return today.sort((a, b) => a.number - b.number);
}

/**
 * A time and a Pitch for every match, as early as possible. No Team plays twice on one day, and each
 * round comes on a later day than the one before. Without room for all, only those that fit.
 */
export function proposeSchedule(request: ScheduleRequest): ScheduledMatch[] {
  const days = new Map<string, ReturnType<typeof findTimes>>();
  for (const time of findTimes(request)) {
    const day = matchDay(time.startAt);
    days.set(day, [...(days.get(day) ?? []), time]);
  }
  const scheduled: ScheduledMatch[] = [];
  let left = matchesFor(request.places);
  for (const free of days.values()) {
    // The last match of the day before can run into this one.
    const over = scheduled.at(-1)?.endAt;
    const times = free.filter((time) => !over || time.startAt >= over);
    const stage = left.filter((match) => match.stage === left[0]!.stage);
    const today = stage[0]?.group ? groupMatchesOn(stage, times.length) : stage.slice(0, times.length);
    scheduled.push(...today.map((match, i) => ({ ...match, ...times[i]! })));
    left = left.filter((match) => !today.includes(match));
  }
  return scheduled;
}

/** Why these times can't be a tournament, whatever is on the calendar. Null when they can. */
export function findScheduleProblem(matches: ScheduledMatch[]): string | null {
  const inOrder = [...matches].sort((a, b) => a.number - b.number);
  for (const [i, a] of inOrder.entries()) {
    for (const b of inOrder.slice(i + 1)) {
      if (a.pitchId === b.pitchId && a.startAt < b.endAt && b.startAt < a.endAt) {
        return `Matches ${a.number} and ${b.number} overlap on the same Pitch`;
      }
      if (a.stage !== b.stage) {
        if (isOnLaterDay(b, a)) continue;
        return `Match ${b.number} must be on a later day than match ${a.number}, which is in an earlier round`;
      }
      const team = teamInBoth(a, b);
      if (team && !isOnLaterDay(a, b) && !isOnLaterDay(b, a)) {
        return `${team} would play twice on the same day, in matches ${a.number} and ${b.number}`;
      }
    }
  }
  return null;
}
