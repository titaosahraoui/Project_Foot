import type { OfflinePaymentStatus } from "@prisma/client";
import { addDays, dayOf } from "../lib/algiers-day";
import { findChanges, walkoverScore } from "../modules/tournaments/knockout";
import { proposeSchedule } from "../modules/tournaments/schedule";
import type { PitchKey, TeamKey } from "./seed-world";

/**
 * The tournaments of the development world. The Pitch Owner hosts one that is open for entries, one
 * in its groups and one finished (spec #360). Players host one that is open, and two more are still a
 * proposal and an offer (spec #361). Their times and who goes through come from the tournaments
 * module. Nothing here touches the database.
 */

type SeedResult = { score: [home: number, away: number]; shootout?: [home: number, away: number] } | { absent: TeamKey };

/** What `playSeedTournament` gives a time to. */
interface SeedSchedule {
  /** In days from today: the three days of the groups, the semi-finals and the final. */
  days: [number, number, number, number, number];
  /** The hours the Pitch Owner gave it each day, in Algiers. */
  hours: { from: number; to: number };
}

/** What a Player asked the Pitch Owner for. The Captain of `team` hosts it. */
interface SeedRequest {
  team: TeamKey;
  /** The first and last day that suit them, in days from today. */
  between: [number, number];
  /** 0 is Sunday. */
  weekdays: number[];
  message: string;
}

export interface SeedTournament extends SeedSchedule {
  name: string;
  pitch: PitchKey;
  /** Without one, the Pitch Owner hosts it. */
  byPlayer?: SeedRequest & { priceDzd: number };
  prize: string;
  note?: string;
  entryFeeDzd: number;
  /** At 20:00, in days from today. */
  closesOn: number;
  accepted: Partial<Record<TeamKey, OfflinePaymentStatus>>;
  /** Still waiting for the Host's answer. */
  asked?: TeamKey[];
  /** From the draw, in the order of their places. */
  groups?: Record<string, TeamKey[]>;
  /** By the number of the match. */
  results?: Record<number, SeedResult>;
}

export const SEED_TOURNAMENTS: readonly SeedTournament[] = [
  {
    // Both core Teams can still ask to enter.
    name: "Casbah Night Cup",
    pitch: "casbah",
    prize: "80 000 DZD and a cup",
    note: "Bring a shirt of each colour. Indoor shoes only.",
    entryFeeDzd: 6000,
    days: [16, 17, 18, 19, 20],
    hours: { from: 18, to: 22 },
    closesOn: 13,
    accepted: { c: "PAID_AT_VENUE", d: "UNPAID", f: "UNPAID" },
    asked: ["g", "h"],
  },
  {
    // Its Host answers the Teams and makes the draw in the app. Their own Team is in it.
    name: "El Biar Five Cup",
    pitch: "hydra",
    byPlayer: {
      team: "e",
      between: [21, 34],
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      message: "We're eight Teams who play together every year.",
      priceDzd: 90_000,
    },
    prize: "30 000 DZD and a cup",
    entryFeeDzd: 15_000,
    days: [23, 24, 25, 26, 27],
    hours: { from: 17, to: 23 },
    closesOn: 20,
    accepted: { e: "PAID_AT_VENUE", d: "UNPAID" },
    asked: ["f"],
  },
  {
    // The first day of the groups was yesterday. Match 3 has no score yet.
    name: "Hydra Arena Cup",
    pitch: "hydra",
    prize: "100 000 DZD",
    entryFeeDzd: 8000,
    days: [-1, 2, 3, 9, 10],
    hours: { from: 15, to: 21 },
    closesOn: -4,
    accepted: {
      a: "PAID_AT_VENUE",
      b: "PAID_AT_VENUE",
      c: "PAID_AT_VENUE",
      d: "UNPAID",
      e: "PAID_AT_VENUE",
      f: "PAID_AT_VENUE",
      g: "WAIVED",
      n: "UNPAID",
    },
    groups: { A: ["c", "a", "n", "g"], B: ["f", "b", "d", "e"] },
    results: { 1: { score: [2, 1] }, 2: { score: [1, 3] }, 4: { score: [1, 1] } },
  },
  {
    // Six Teams, so two groups of three. Team G didn't come to its last match.
    name: "Indoor Five Trophy",
    pitch: "casbah",
    prize: "50 000 DZD",
    entryFeeDzd: 5000,
    days: [-14, -13, -11, -9, -8],
    hours: { from: 18, to: 22 },
    closesOn: -17,
    accepted: {
      c: "PAID_AT_VENUE",
      d: "PAID_AT_VENUE",
      e: "PAID_AT_VENUE",
      f: "PAID_AT_VENUE",
      g: "PAID_AT_VENUE",
      n: "WAIVED",
    },
    groups: { A: ["f", "e", "g"], B: ["c", "d", "n"] },
    results: {
      1: { score: [3, 1] },
      3: { score: [2, 1] },
      5: { score: [2, 0] },
      7: { score: [2, 2] },
      10: { absent: "g" },
      12: { score: [1, 0] },
      13: { score: [2, 1] },
      14: { score: [1, 1], shootout: [4, 3] },
      15: { score: [2, 0] },
    },
  },
];

export interface SeedProposal extends SeedRequest {
  name: string;
  pitch: PitchKey;
  /** With one, it waits for its Host. Without, for the Pitch Owner. */
  offer?: SeedSchedule & { priceDzd: number };
}

export const SEED_PROPOSALS: readonly SeedProposal[] = [
  {
    name: "Kouba Stars Cup",
    pitch: "casbah",
    team: "c",
    between: [24, 37],
    weekdays: [4, 5, 6],
    message: "Seven Teams have said yes already. We'd like to play the final on a Friday.",
  },
  {
    name: "Casbah Derby Cup",
    pitch: "hydra",
    team: "b",
    between: [29, 42],
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    message: "Evenings after 17:00, please.",
    offer: { days: [30, 31, 32, 33, 34], hours: { from: 17, to: 23 }, priceDzd: 85_000 },
  },
];

/** Its matches in order, with their Teams and scores. The knockout has the Teams that went through. */
export function playSeedTournament(
  { name, days, hours, groups, results = {} }: SeedSchedule & Pick<SeedTournament, "name" | "groups" | "results">,
  pitch: { id: string; bufferMinutes: number },
  now: Date,
) {
  const teamAt = (source: string): string | null => groups?.[source[0]!]?.[Number(source[1]) - 1] ?? null;
  const schedule = proposeSchedule({
    places: 8,
    durationMinutes: 60,
    pitches: [pitch],
    days: days.map((offset) => addDays(dayOf(now), offset)),
    startMinute: hours.from * 60,
    endMinute: hours.to * 60,
    notBefore: new Date(0),
    isFree: () => true,
  });
  let matches = schedule
    .map((match) => {
      const inGroup = match.stage === "GROUP";
      return {
        ...match,
        homeTeamId: inGroup ? teamAt(match.home) : null,
        awayTeamId: inGroup ? teamAt(match.away) : null,
        homeScore: null as number | null,
        awayScore: null as number | null,
        homeShootout: null as number | null,
        awayShootout: null as number | null,
        walkover: false,
        holdsTime: true,
        isBooked: false,
      };
    })
    // The draw gives back the times of the places nobody took.
    .filter((match) => !groups || match.stage !== "GROUP" || (match.homeTeamId && match.awayTeamId));

  for (const [number, result] of Object.entries(results).sort(([a], [b]) => Number(a) - Number(b))) {
    // As ids, these are the Teams' letters, so the same Teams go through on every run.
    const changes = findChanges(matches, { seed: name, goneTeamIds: new Set(), now });
    matches = matches.map((match) => {
      const { homeTeamId, awayTeamId } = changes.find((change) => change.match === match) ?? match;
      if (match.number !== Number(number)) return { ...match, homeTeamId, awayTeamId };
      const outcome =
        "absent" in result
          ? { ...walkoverScore(homeTeamId !== result.absent, awayTeamId !== result.absent), walkover: true }
          : {
              homeScore: result.score[0],
              awayScore: result.score[1],
              homeShootout: result.shootout?.[0] ?? null,
              awayShootout: result.shootout?.[1] ?? null,
            };
      return { ...match, homeTeamId, awayTeamId, ...outcome };
    });
  }
  return matches.map(({ homeTeamId, awayTeamId, isBooked: _isBooked, ...match }) => {
    const home = homeTeamId as TeamKey | null;
    const away = awayTeamId as TeamKey | null;
    // From the moment its Teams are known, its Booking holds the time.
    return { ...match, home, away, homeSource: match.home, awaySource: match.away, holdsTime: !home || !away };
  });
}
