import { ApiError } from "@footconnect/api-client";
import { describe, expect, it } from "vitest";
import type { TournamentSchedule } from "@footconnect/shared";
import {
  checkDetails,
  checkInput,
  checkScheduleOptions,
  findObstacles,
  isRefusal,
  moveMatch,
  newTournamentForm,
  obstacleCopy,
  offeredDays,
  readRefusedSchedule,
  timesKey,
  tournamentWarningCopy,
} from "./newTournament";

const NOW = new Date("2027-01-10T10:00:00Z");
const PITCH = "00000000-0000-4000-8000-000000000001";
const OTHER_PITCH = "00000000-0000-4000-8000-000000000002";
const form = { ...newTournamentForm(NOW), name: "Hydra Cup", entryFeeDzd: "5 000", prize: "Kits for the winner", pitchIds: [PITCH] };
const problems = (check: ReturnType<typeof checkDetails> | ReturnType<typeof checkScheduleOptions>) => (check.ok ? [] : check.problems.map((p) => p.field));

type Match = TournamentSchedule["matches"][number];
const match = (number: number, patch: Partial<Match> = {}): Match => ({
  number,
  stage: "GROUP",
  group: "A",
  home: "A1",
  away: "A2",
  pitchId: PITCH,
  startAt: "2027-01-20T17:00:00.000Z",
  endAt: "2027-01-20T18:00:00.000Z",
  clashes: [],
  warnings: [],
  ...patch,
});
const CLASH = { kind: "BOOKING", id: OTHER_PITCH, startAt: "2027-01-20T17:00:00.000Z", endAt: "2027-01-20T18:00:00.000Z" } as const;

describe("step 1, the details", () => {
  it("sends the fee in minor units and the closing time in UTC, without an empty note", () => {
    expect(checkDetails(form, NOW)).toEqual({
      ok: true,
      input: {
        name: "Hydra Cup",
        format: "FIVE_A_SIDE",
        durationMinutes: 60,
        places: 8,
        entryFeeAmountMinor: 500_000,
        prize: "Kits for the winner",
        closesAt: "2027-01-17T19:00:00.000Z",
      },
    });
  });

  it("names every problem in the order of the form", () => {
    expect(problems(checkDetails({ ...form, name: "ab", entryFeeDzd: "free", prize: " ", note: "x".repeat(281), closesDay: "" }, NOW))).toEqual([
      "tournament-name",
      "tournament-fee",
      "tournament-prize",
      "tournament-note",
      "tournament-closes-day",
    ]);
    expect(checkDetails({ ...form, entryFeeDzd: "0" }, NOW).ok).toBe(true);
    expect(problems(checkDetails({ ...form, closesDay: "2027-01-10", closesTime: "11:00" }, NOW))).toEqual(["tournament-closes-day"]);
  });
});

describe("step 2, the days and hours", () => {
  it("offers days after entries close until the Host chooses their own", () => {
    expect(offeredDays(form)).toEqual({ firstDay: "2027-01-20", lastDay: "2027-01-26" });
    expect(offeredDays({ ...form, places: 16 })).toEqual({ firstDay: "2027-01-20", lastDay: "2027-02-02" });
    expect(offeredDays({ ...form, firstDay: "2027-02-01" })).toEqual({ firstDay: "2027-02-01", lastDay: "2027-02-07" });
  });

  it("asks for times on the chosen weekdays only", () => {
    const check = checkScheduleOptions({ ...form, weekdays: [5, 6], endTime: "01:00" });
    expect(check).toMatchObject({ ok: true, input: { days: ["2027-01-22", "2027-01-23"], startMinute: 1080, endMinute: 60, pitchIds: [PITCH] } });
  });

  it("names what is missing", () => {
    expect(problems(checkScheduleOptions({ ...form, pitchIds: [], lastDay: "2027-01-19" }))).toEqual(["tournament-pitches", "tournament-last-day"]);
    expect(problems(checkScheduleOptions({ ...form, weekdays: [] }))).toEqual(["tournament-weekdays"]);
    expect(problems(checkScheduleOptions({ ...form, lastDay: "2027-03-22" }))).toEqual([]);
    expect(problems(checkScheduleOptions({ ...form, lastDay: "2027-03-23" }))).toEqual(["tournament-last-day"]);
  });

  it("keeps the times when only the closing time changes", () => {
    const key = (patch: Partial<typeof form>) => {
      const check = checkScheduleOptions({ ...form, firstDay: "2027-01-20", ...patch });
      return check.ok ? timesKey(check.input) : null;
    };
    expect(key({ closesTime: "21:00" })).toBe(key({}));
    expect(key({ durationMinutes: 90 })).not.toBe(key({}));
    expect(key({ endTime: "22:00" })).not.toBe(key({}));
  });
});

describe("the times", () => {
  it("moves one match, keeps its length and forgets what was in its way", () => {
    const moved = moveMatch([match(1, { clashes: [CLASH] }), match(2)], 1, { pitchId: OTHER_PITCH, startAt: "2027-01-21T20:30:00.000Z" });
    expect(moved[0]).toMatchObject({ pitchId: OTHER_PITCH, startAt: "2027-01-21T20:30:00.000Z", endAt: "2027-01-21T21:30:00.000Z", clashes: [] });
    expect(moved[1]).toEqual(match(2));
    expect(checkInput(form, "2027-01-17T19:00:00.000Z", moved).matches[0]).toEqual({ number: 1, pitchId: OTHER_PITCH, startAt: "2027-01-21T20:30:00.000Z" });
  });

  it("says what is in the way, and asks again when a warning changes", () => {
    const one = findObstacles([match(1, { clashes: [CLASH] }), match(2, { warnings: ["ACROSS_MIDNIGHT"] }), match(3)]);
    expect(obstacleCopy(one)).toBe("1 match clashes. 1 match has a warning.");
    const two = findObstacles([match(2, { warnings: ["ACROSS_MIDNIGHT", "INSIDE_BUFFER"] }), match(3, { warnings: ["INSIDE_BUFFER"] })]);
    expect(obstacleCopy(two)).toBe("2 matches have a warning.");
    expect(two.question).not.toBe(one.question);
    expect(obstacleCopy(findObstacles([match(1)]))).toBeNull();
    expect(tournamentWarningCopy("INSIDE_BUFFER", 15)).toBe("Inside the 15-minute Buffer");
  });
});

describe("a refused publication", () => {
  const schedule = { matches: [match(1, { clashes: [CLASH] })] };

  it("reads the schedule that comes back, and nothing from a rule without one", () => {
    expect(readRefusedSchedule(new ApiError(409, "Taken", { code: "INVENTORY_CONFLICT", details: schedule }))).toEqual(schedule);
    expect(readRefusedSchedule(new ApiError(422, "Too late", { code: "CONDITIONS_VIOLATION" }))).toBeNull();
    expect(readRefusedSchedule(new TypeError("Failed to fetch"))).toBeNull();
  });

  it("only trusts an answer from the API to mean that nothing was published", () => {
    expect(isRefusal(new ApiError(422, "Too late"))).toBe(true);
    expect(isRefusal(new ApiError(502, "Bad gateway"))).toBe(false);
    expect(isRefusal(new TypeError("Failed to fetch"))).toBe(false);
  });
});
