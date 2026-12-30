import { TOURNAMENT_MATCH_COUNT, type TournamentPlaces } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { findScheduleProblem, haveDaysInCommon, proposeSchedule, type ScheduledMatch, type ScheduleRequest } from "./schedule";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Algiers time. */
const at = (day: string, time: string) => new Date(`${day}T${time}:00+01:00`);
const algiers = (time: Date) => new Date(time.getTime() + HOUR_MS).toISOString().slice(0, 16);
/** The evening a match belongs to: it lasts until 06:00. */
const evening = (time: Date) => new Date(time.getTime() + HOUR_MS - 6 * HOUR_MS).toISOString().slice(0, 10);
const daysFrom = (first: string, count: number) =>
  Array.from({ length: count }, (_, i) => new Date(Date.parse(first) + i * DAY_MS).toISOString().slice(0, 10));

const request = (changes: Partial<ScheduleRequest> = {}): ScheduleRequest => ({
  places: 8,
  durationMinutes: 60,
  pitches: [{ id: "a", bufferMinutes: 0 }],
  days: daysFrom("2027-02-08", 5),
  startMinute: 21 * 60,
  endMinute: 60,
  notBefore: at("2027-01-01", "00:00"),
  isFree: () => true,
  ...changes,
});
const summary = (matches: ScheduledMatch[]) =>
  matches.map((m) => `${m.number} ${algiers(m.startAt)} ${m.home} v ${m.away}`);

describe("the proposed schedule", () => {
  it("fills five Ramadan evenings with 8 Teams", () => {
    expect(summary(proposeSchedule(request()))).toEqual([
      "1 2027-02-08T21:00 A1 v A2",
      "2 2027-02-08T22:00 A3 v A4",
      "3 2027-02-08T23:00 B1 v B2",
      "4 2027-02-09T00:00 B3 v B4",
      "5 2027-02-09T21:00 A1 v A3",
      "6 2027-02-09T22:00 A2 v A4",
      "7 2027-02-09T23:00 B1 v B3",
      "8 2027-02-10T00:00 B2 v B4",
      "9 2027-02-10T21:00 A1 v A4",
      "10 2027-02-10T22:00 A2 v A3",
      "11 2027-02-10T23:00 B1 v B4",
      "12 2027-02-11T00:00 B2 v B3",
      "13 2027-02-11T21:00 A1 v B2",
      "14 2027-02-11T22:00 B1 v A2",
      "15 2027-02-12T21:00 W13 v W14",
    ]);
  });

  it("keeps two Teams of one group apart until the final, with 16 Teams in six evenings", () => {
    const pitches = ["a", "b"].map((id) => ({ id, bufferMinutes: 0 }));
    const matches = proposeSchedule(request({ places: 16, pitches, days: daysFrom("2027-02-08", 6) }));
    expect(matches).toHaveLength(31);
    expect(matches.slice(24).map((m) => `${m.number} ${m.stage} ${m.home} v ${m.away}`)).toEqual([
      "25 QUARTER_FINAL A1 v B2",
      "26 QUARTER_FINAL C1 v D2",
      "27 QUARTER_FINAL B1 v A2",
      "28 QUARTER_FINAL D1 v C2",
      "29 SEMI_FINAL W25 v W26",
      "30 SEMI_FINAL W27 v W28",
      "31 FINAL W29 v W30",
    ]);
  });

  describe.each([8, 16] as TournamentPlaces[])("with %i places", (places) => {
    it.each(
      [1, 2, 3].flatMap((pitches) =>
        [
          { hours: "18:00 to 22:00", startMinute: 18 * 60, endMinute: 22 * 60 },
          { hours: "21:30 to 02:30", startMinute: 21.5 * 60, endMinute: 2.5 * 60 },
          { hours: "00:30 to 03:30", startMinute: 30, endMinute: 3.5 * 60 },
          { hours: "05:00 to 10:00", startMinute: 5 * 60, endMinute: 10 * 60 },
        ].map((hours) => ({ pitches, ...hours })),
      ),
    )("no Team plays twice on one evening, on $pitches Pitches from $hours", ({ pitches, startMinute, endMinute }) => {
      const matches = proposeSchedule(
        request({
          places,
          startMinute,
          endMinute,
          durationMinutes: 90,
          pitches: ["a", "b", "c"].slice(0, pitches).map((id) => ({ id, bufferMinutes: 15 })),
          days: daysFrom("2027-02-08", 40),
          // A third of the times are taken, unevenly.
          isFree: (pitchId, startAt) => (startAt.getTime() / 1_800_000 + pitchId.charCodeAt(0)) % 7 > 1,
        }),
      );
      expect(matches.map((m) => m.number).sort((a, b) => a - b)).toEqual(
        Array.from({ length: TOURNAMENT_MATCH_COUNT[places] }, (_, i) => i + 1),
      );

      const group = matches.filter((m) => m.stage === "GROUP");
      const played = group.flatMap((m) => [m.home, m.away].map((team) => `${team} ${evening(m.startAt)}`));
      expect(new Set(played).size).toBe(played.length);
      // Nor two matches at once, when one runs past the hour a new day starts at.
      for (const team of new Set(group.flatMap((m) => [m.home, m.away]))) {
        const own = group.filter((m) => m.home === team || m.away === team);
        own.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
        expect(own.slice(1).every((m, i) => m.startAt >= own[i]!.endAt)).toBe(true);
      }
      // Every Team meets the three others of its group once.
      const pairs = group.map((m) => [m.home, m.away].sort().join(" v "));
      expect(new Set(pairs).size).toBe((places / 4) * 6);
      expect(group.every((m) => m.home[0] === m.group && m.away[0] === m.group)).toBe(true);

      const stages = ["GROUP", "QUARTER_FINAL", "SEMI_FINAL", "FINAL"].map((stage) =>
        matches.filter((m) => m.stage === stage).map((m) => evening(m.startAt)).sort(),
      );
      const [first, ...later] = stages.filter((evenings) => evenings.length > 0);
      later.reduce((before, after) => {
        expect(after[0]! > before.at(-1)!).toBe(true);
        return after;
      }, first!);

      expect(findScheduleProblem(matches)).toBeNull();
    });
  });

  it("keeps each Pitch's Buffer, and starts on the half-hour", () => {
    const pitches = [
      { id: "a", bufferMinutes: 15 },
      { id: "b", bufferMinutes: 0 },
    ];
    const monday = proposeSchedule(request({ pitches })).filter((m) => evening(m.startAt) === "2027-02-08");
    expect(monday.map((m) => `${m.pitchId} ${algiers(m.startAt).slice(11)}`)).toEqual([
      "a 21:00",
      "b 21:00",
      "b 22:00",
      "a 22:30",
    ]);
  });

  it("uses what a busy evening has left, so no evening is lost", () => {
    // Room for 3 on Tuesday and 1 on Thursday, 12 group matches in all.
    const taken = [at("2027-02-09", "21:00"), ...["21:00", "22:00", "23:00"].map((t) => at("2027-02-11", t))];
    const matches = proposeSchedule(
      request({
        days: daysFrom("2027-02-08", 6),
        isFree: (_, startAt) => !taken.some((time) => time.getTime() === startAt.getTime()),
      }),
    );
    expect(matches).toHaveLength(15);
    expect(algiers(matches.at(-1)!.startAt)).toBe("2027-02-13T21:00");
  });

  it("starts no match too early, and stops when the days are full", () => {
    const late = proposeSchedule(request({ notBefore: at("2027-02-09", "22:10") }));
    expect(algiers(late[0]!.startAt)).toBe("2027-02-09T22:30");
    expect(late.length).toBeLessThan(15);
  });
});

describe("the Host's own times", () => {
  const matches = proposeSchedule(request());
  const move = (from: ScheduledMatch[], number: number, change: Partial<ScheduledMatch>) =>
    from.map((m) => {
      if (m.number !== number) return m;
      const startAt = change.startAt ?? m.startAt;
      return { ...m, ...change, startAt, endAt: new Date(startAt.getTime() + HOUR_MS) };
    });
  const problem = (number: number, change: Partial<ScheduledMatch>) => findScheduleProblem(move(matches, number, change));

  it("can't have a Team twice on one evening, also after midnight", () => {
    expect(problem(5, { startAt: at("2027-02-08", "20:00") })).toBe(
      "A1 would play twice on the same day, in matches 1 and 5",
    );
    expect(problem(5, { startAt: at("2027-02-09", "05:30") })).toContain("matches 1 and 5");
    expect(problem(5, { startAt: at("2027-02-09", "06:00") })).toBeNull();
  });

  it("can't have a Team in two matches at once, or a round before the last one is over, around 06:00", () => {
    const late = { startAt: at("2027-02-09", "05:30") };
    const next = { startAt: at("2027-02-09", "06:00"), pitchId: "b" };
    expect(findScheduleProblem(move(move(matches, 1, late), 5, next))).toContain("A1 would play twice");
    const final = { startAt: at("2027-02-12", "06:00"), pitchId: "b" };
    expect(findScheduleProblem(move(move(matches, 14, { startAt: at("2027-02-12", "05:30") }), 15, final))).toContain(
      "Match 15 must be on a later day than match 14",
    );
  });

  it("can't have a round on the same day as the one before", () => {
    expect(problem(13, { startAt: at("2027-02-10", "20:00") })).toBe(
      "Match 13 must be on a later day than match 9, which is in an earlier round",
    );
    expect(problem(15, { startAt: at("2027-02-11", "23:00") })).toContain("match 13");
  });

  it("can't overlap on one Pitch", () => {
    expect(problem(2, { startAt: at("2027-02-08", "21:30") })).toBe("Matches 1 and 2 overlap on the same Pitch");
    expect(problem(2, { startAt: at("2027-02-08", "21:30"), pitchId: "b" })).toBeNull();
  });
});

describe("the days two tournaments have in common", () => {
  const match = (day: string, from: string, to: string) => [{ startAt: at(day, from), endAt: at(day, to) }];

  it("counts a match until 06:00 with the evening before, and one that runs past it with both", () => {
    const opener = match("2027-02-13", "06:00", "07:00");
    expect(haveDaysInCommon(match("2027-02-13", "05:00", "06:00"), opener)).toBe(false);
    expect(haveDaysInCommon(match("2027-02-13", "05:30", "06:30"), opener)).toBe(true);
    expect(haveDaysInCommon(opener, match("2027-02-13", "05:30", "06:30"))).toBe(true);
    expect(haveDaysInCommon(match("2027-02-12", "21:00", "22:00"), match("2027-02-13", "00:00", "01:00"))).toBe(true);
  });
});
