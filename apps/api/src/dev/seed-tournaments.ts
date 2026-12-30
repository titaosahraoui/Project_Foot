import type { OfflinePaymentStatus } from "@prisma/client";
import { addDays, dayOf } from "../lib/algiers-day";
import { findChanges, walkoverScore } from "../modules/tournaments/knockout";
import { proposeSchedule } from "../modules/tournaments/schedule";
import type { PitchKey, TeamKey } from "./seed-world";

/**
 * The three tournaments of the development world: one open for entries, one in its groups and one
 * finished (spec #360). Their times and who goes through come from the tournaments module. Nothing
 * here touches the database.
 */

type SeedResult = { score: [home: number, away: number]; shootout?: [home: number, away: number] } | { absent: TeamKey };

export interface SeedTournament {
  name: string;
  pitch: PitchKey;
  prize: string;
  note?: string;
  entryFeeDzd: number;
  /** In days from today: the three days of the groups, the semi-finals and the final. */
  days: [number, number, number, number, number];
  /** The hours the Host gave it each day, in Algiers. */
  hours: { from: number; to: number };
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

/** Its matches in order, with their Teams and scores. The knockout has the Teams that went through. */
export function playSeedTournament(
  { name, days, hours, groups, results = {} }: SeedTournament,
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
