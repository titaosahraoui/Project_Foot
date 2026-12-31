import type { Insights, InsightsHour } from "@footconnect/shared";
import { INSIGHTS_MAX_DAYS } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import {
  answerTimeLabel,
  bufferNote,
  changeLabel,
  hasNothingYet,
  hourLabel,
  insightsDays,
  moveInHours,
  openHoursLabel,
  parseInsightsSearch,
  periodLabel,
  weekHours,
} from "./insights";

const cell = (dayOfWeek: number, hour: number, percent: number | null, bookedMinutes = 0, openMinutes = 0): InsightsHour => ({ dayOfWeek, hour, percent, bookedMinutes, openMinutes });

describe("the period and the Pitch in the address", () => {
  it("keeps them, so going back shows the same numbers", () => {
    expect(parseInsightsSearch({ period: "last-month", pitchId: "p1" })).toEqual({ period: "last-month", pitchId: "p1" });
  });
  it("clears what it doesn't know, which means This month for every Pitch", () => {
    // Set to undefined, not left out: the router lays the result over the address as it was typed.
    const cleared = { period: undefined, pitchId: undefined };
    expect(parseInsightsSearch({ period: "last-year", pitchId: "" })).toStrictEqual(cleared);
    expect(parseInsightsSearch({ pitchId: 42 })).toStrictEqual(cleared);
  });
});

describe("the days of a period", () => {
  // A Tuesday.
  const today = "2027-01-12";

  it("runs from Sunday to Saturday for This week, like Schedule", () => {
    expect(insightsDays("this-week", today)).toEqual({ startDay: "2027-01-10", endDay: "2027-01-16" });
    expect(insightsDays("this-week", "2027-01-10")).toEqual({ startDay: "2027-01-10", endDay: "2027-01-16" });
    expect(insightsDays("this-week", "2027-01-16")).toEqual({ startDay: "2027-01-10", endDay: "2027-01-16" });
  });
  it("covers whole months for the others, also across a year", () => {
    expect(insightsDays("this-month", today)).toEqual({ startDay: "2027-01-01", endDay: "2027-01-31" });
    expect(insightsDays("last-month", today)).toEqual({ startDay: "2026-12-01", endDay: "2026-12-31" });
    expect(insightsDays("last-3-months", today)).toEqual({ startDay: "2026-10-01", endDay: "2026-12-31" });
    expect(insightsDays("last-month", "2028-03-31")).toEqual({ startDay: "2028-02-01", endDay: "2028-02-29" });
  });
  it("never asks for more days than the API answers", () => {
    for (let month = 1; month <= 12; month++) {
      const { startDay, endDay } = insightsDays("last-3-months", `2027-${String(month).padStart(2, "0")}-15`);
      expect((Date.parse(endDay) - Date.parse(startDay)) / 86_400_000 + 1).toBeLessThanOrEqual(INSIGHTS_MAX_DAYS);
    }
  });
  it("reads as its first and last day, with both years when they differ", () => {
    expect(periodLabel({ startDay: "2027-01-01", endDay: "2027-01-31" })).toBe("1 Jan – 31 Jan 2027");
    expect(periodLabel({ startDay: "2026-12-27", endDay: "2027-01-02" })).toBe("27 Dec 2026 – 2 Jan 2027");
  });
});

describe("a change from the period before", () => {
  it("always has its sign, so it never depends on colour", () => {
    expect(changeLabel(8, "percent")).toBe("+8%");
    expect(changeLabel(-12, "percent")).toBe("−12%");
    expect(changeLabel(5, "points")).toBe("+5 points");
    expect(changeLabel(-1, "points")).toBe("−1 point");
    expect(changeLabel(0, "percent")).toBe("No change");
  });
  it("shows nothing when there is nothing to compare with", () => {
    expect(changeLabel(null, "percent")).toBeNull();
    expect(changeLabel(undefined, "points")).toBeNull();
  });
});

describe("the time to answer", () => {
  it("is in minutes, then in hours and minutes", () => {
    expect(answerTimeLabel(0)).toBe("less than a minute");
    expect(answerTimeLabel(41)).toBe("41 min");
    expect(answerTimeLabel(120)).toBe("2 h");
    expect(answerTimeLabel(125)).toBe("2 h 5 min");
  });
});

describe("occupancy", () => {
  it("says the hours it is made of, and that there are none yet", () => {
    expect(openHoursLabel({ bookedMinutes: 24_750, openMinutes: 53_760 })).toBe("412.5 of 896 open hours");
    expect(openHoursLabel({ bookedMinutes: 0, openMinutes: 0 })).toBe("No open hours have passed");
  });
});

describe("when the Pitches are full", () => {
  it("has a row for each hour that is open on some day, and blanks where it never is", () => {
    const rows = weekHours([cell(0, 18, 40), cell(5, 18, 80), cell(5, 9, 10)]);
    expect(rows.map((row) => row.time)).toEqual(["09:00", "18:00"]);
    expect(rows[1]!.cells.map((c) => c?.percent ?? null)).toEqual([40, null, null, null, null, 80, null]);
    expect(rows[0]!.cells[0]).toBeNull();
  });

  it("says each hour in full", () => {
    expect(hourLabel(2, "20:00", cell(2, 20, 90, 540, 600))).toBe("Tuesdays 20:00, 90%, 9 of 10 hours");
    expect(hourLabel(0, "09:00", cell(0, 9, 50, 30, 60))).toBe("Sundays 09:00, 50%, 0.5 of 1 hour");
    expect(hourLabel(5, "22:00", cell(5, 22, null))).toBe("Fridays 22:00, still to come");
    expect(hourLabel(5, "03:00", null)).toBe("Fridays 03:00, closed");
  });

  it("moves between hours with the arrow keys, Home and End, and stops at the edges", () => {
    expect(moveInHours({ row: 0, day: 0 }, "ArrowRight", 3)).toEqual({ row: 0, day: 1 });
    expect(moveInHours({ row: 0, day: 0 }, "ArrowUp", 3)).toEqual({ row: 0, day: 0 });
    expect(moveInHours({ row: 2, day: 6 }, "ArrowDown", 3)).toEqual({ row: 2, day: 6 });
    expect(moveInHours({ row: 1, day: 3 }, "Home", 3)).toEqual({ row: 1, day: 0 });
    expect(moveInHours({ row: 1, day: 3 }, "End", 3)).toEqual({ row: 1, day: 6 });
    expect(moveInHours({ row: 1, day: 3 }, "Tab", 3)).toBeNull();
  });
});

describe("the note on the Buffer", () => {
  const hydra = { id: "p1", name: "Hydra Arena", bufferMinutes: 15 } as const;
  const casbah = { id: "p2", name: "Casbah Indoor Five", bufferMinutes: 0 } as const;
  const elBiar = { id: "p3", name: "El Biar Grass Park", bufferMinutes: 30 } as const;

  it("names the Pitches that can't reach 100%", () => {
    expect(bufferNote([hydra, casbah, elBiar], undefined)).toBe("The Buffer isn't booked time, so Hydra Arena and El Biar Grass Park can't reach 100%.");
    expect(bufferNote([hydra, casbah], "p1")).toBe("The Buffer isn't booked time, so Hydra Arena can't reach 100%.");
  });
  it("is left out when no Pitch shown has one", () => {
    expect(bufferNote([hydra, casbah], "p2")).toBeNull();
    expect(bufferNote([casbah], undefined)).toBeNull();
  });
});

describe("the page for an owner with no Bookings", () => {
  const nothing = {
    bookings: { total: 0, footConnect: 0, direct: 0 },
    requests: { received: 0 },
    tournaments: { takenAmountMinor: 0, unpaidAmountMinor: 0, unpaidCount: 0 },
    comparison: null,
  } as Insights;

  it("shows until there is a Booking, a request, an Entry Fee or a period before to compare with", () => {
    expect(hasNothingYet(nothing)).toBe(true);
    expect(hasNothingYet({ ...nothing, tournaments: null })).toBe(true);
    expect(hasNothingYet({ ...nothing, tournaments: { takenAmountMinor: 500_000, unpaidAmountMinor: 0, unpaidCount: 0 } })).toBe(false);
    expect(hasNothingYet({ ...nothing, tournaments: { takenAmountMinor: 0, unpaidAmountMinor: 500_000, unpaidCount: 1 } })).toBe(false);
    expect(hasNothingYet({ ...nothing, bookings: { total: 1, footConnect: 0, direct: 1 } })).toBe(false);
    expect(hasNothingYet({ ...nothing, requests: { ...nothing.requests, received: 1 } })).toBe(false);
    expect(hasNothingYet({ ...nothing, comparison: { startDay: "2026-12-01", endDay: "2026-12-12", takenPercent: -100, bookingsPercent: -100, occupancyPoints: -40 } })).toBe(false);
  });
});
