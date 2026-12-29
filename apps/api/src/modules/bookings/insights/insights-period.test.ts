import { describe, expect, it } from "vitest";
import { periodBefore } from "./insights-period";

describe("the period Insights compares with", () => {
  const at = (day: string, time = "10:00") => new Date(`${day}T${time}:00+01:00`);

  it("is the same days of the month before", () => {
    expect(periodBefore({ startDay: "2027-01-01", endDay: "2027-01-31" }, at("2027-01-12"))).toEqual({
      startDay: "2026-12-01",
      endDay: "2026-12-12",
    });
  });

  it("is the same weekdays of the week before", () => {
    // Sunday to Saturday, on the Tuesday.
    expect(periodBefore({ startDay: "2027-01-10", endDay: "2027-01-16" }, at("2027-01-12"))).toEqual({
      startDay: "2027-01-03",
      endDay: "2027-01-05",
    });
  });

  it("starts earlier when the month before is shorter, so the days are as many", () => {
    expect(periodBefore({ startDay: "2027-03-01", endDay: "2027-03-31" }, at("2027-05-01"))).toEqual({
      startDay: "2027-01-29",
      endDay: "2027-02-28",
    });
  });

  it("is the three months before three whole months", () => {
    // 1 October to 31 December is 92 days, and so is 1 July to 30 September.
    expect(periodBefore({ startDay: "2026-10-01", endDay: "2026-12-31" }, at("2027-01-12"))).toEqual({
      startDay: "2026-07-01",
      endDay: "2026-09-30",
    });
  });

  it("changes day at midnight in Algiers", () => {
    const month = { startDay: "2027-01-01", endDay: "2027-01-31" };
    expect(periodBefore(month, at("2027-01-12", "23:59"))!.endDay).toBe("2026-12-12");
    expect(periodBefore(month, at("2027-01-13", "00:00"))!.endDay).toBe("2026-12-13");
  });

  it("is nothing for a period that hasn't started", () => {
    expect(periodBefore({ startDay: "2027-02-01", endDay: "2027-02-28" }, at("2027-01-12"))).toBeNull();
  });
});
