import { describe, expect, it } from "vitest";
import { addOperatingHoursRule, findRuleConflict, toSetRulesInput, type HoursRule } from "./operatingHours";

const rule = (dayOfWeek: number, start: number, end: number, isActive = true): HoursRule => ({
  dayOfWeek,
  startMinute: start,
  endMinute: end,
  isActive,
});

describe("addOperatingHoursRule", () => {
  it("adds a valid window as minutes-of-day", () => {
    const result = addOperatingHoursRule([], { dayOfWeek: 1, startTime: "09:00", endTime: "12:30", isActive: true });
    expect(result).toEqual({ ok: true, rules: [rule(1, 540, 750)] });
  });

  it("keeps the existing rules and appends the new one", () => {
    const existing = [rule(1, 540, 720)];
    const result = addOperatingHoursRule(existing, { dayOfWeek: 1, startTime: "14:00", endTime: "18:00", isActive: false });
    expect(result).toEqual({ ok: true, rules: [rule(1, 540, 720), rule(1, 840, 1080, false)] });
  });

  it("accepts a window that ends at midnight (24:00)", () => {
    const result = addOperatingHoursRule([], { dayOfWeek: 5, startTime: "20:00", endTime: "24:00", isActive: true });
    expect(result).toEqual({ ok: true, rules: [rule(5, 1200, 1440)] });
  });

  it("refuses a time that is not HH:mm", () => {
    for (const startTime of ["", "9", "09:0", "abc", "09:60", "25:00"]) {
      const result = addOperatingHoursRule([], { dayOfWeek: 1, startTime, endTime: "12:00", isActive: true });
      expect(result).toEqual({ ok: false, error: "Invalid time format. Please use HH:mm (e.g. 09:00)." });
    }
  });

  it("refuses times off the half-hour", () => {
    const expected = { ok: false, error: "Operating Hours must start and end on the half-hour (:00 or :30)." };
    expect(addOperatingHoursRule([], { dayOfWeek: 1, startTime: "09:15", endTime: "12:00", isActive: true })).toEqual(expected);
    expect(addOperatingHoursRule([], { dayOfWeek: 1, startTime: "09:00", endTime: "12:45", isActive: true })).toEqual(expected);
  });

  it("refuses an end that is not after the start", () => {
    const expected = { ok: false, error: "End time must be after start time." };
    expect(addOperatingHoursRule([], { dayOfWeek: 1, startTime: "12:00", endTime: "12:00", isActive: true })).toEqual(expected);
    expect(addOperatingHoursRule([], { dayOfWeek: 1, startTime: "12:00", endTime: "09:00", isActive: true })).toEqual(expected);
  });

  it("accepts the shortest window the half-hour grid allows, 30 minutes", () => {
    const result = addOperatingHoursRule([], { dayOfWeek: 1, startTime: "12:00", endTime: "12:30", isActive: true });
    expect(result).toEqual({ ok: true, rules: [rule(1, 720, 750)] });
  });

  it("refuses an overlap with a rule on the same day and names the day", () => {
    const result = addOperatingHoursRule([rule(2, 540, 720)], { dayOfWeek: 2, startTime: "11:00", endTime: "13:00", isActive: true });
    expect(result).toEqual({
      ok: false,
      error: "Conflict on Tuesday: rule (09:00–12:00) overlaps with (11:00–13:00).",
    });
  });

  it("allows windows that touch end to start", () => {
    const result = addOperatingHoursRule([rule(2, 540, 720)], { dayOfWeek: 2, startTime: "12:00", endTime: "13:00", isActive: true });
    expect(result.ok).toBe(true);
  });

  it("allows the same hours on another day", () => {
    const result = addOperatingHoursRule([rule(2, 540, 720)], { dayOfWeek: 3, startTime: "09:00", endTime: "12:00", isActive: true });
    expect(result.ok).toBe(true);
  });

  it("ignores inactive rules when checking overlap", () => {
    const result = addOperatingHoursRule([rule(2, 540, 720, false)], { dayOfWeek: 2, startTime: "10:00", endTime: "11:00", isActive: true });
    expect(result.ok).toBe(true);
  });
});

describe("findRuleConflict", () => {
  it("returns null for no rules and for clean rules", () => {
    expect(findRuleConflict([])).toBeNull();
    expect(findRuleConflict([rule(0, 540, 720), rule(0, 720, 900), rule(1, 540, 900)])).toBeNull();
  });

  it("finds an overlap whatever order the rules were added in", () => {
    expect(findRuleConflict([rule(4, 840, 1080), rule(4, 600, 900)])).toBe(
      "Conflict on Thursday: rule (10:00–15:00) overlaps with (14:00–18:00).",
    );
  });

  it("finds a rule that swallows another", () => {
    expect(findRuleConflict([rule(6, 480, 1200), rule(6, 600, 660), rule(6, 1260, 1380)])).toBe(
      "Conflict on Saturday: rule (08:00–20:00) overlaps with (10:00–11:00).",
    );
  });

  it("skips inactive rules", () => {
    expect(findRuleConflict([rule(0, 540, 720), rule(0, 600, 660, false)])).toBeNull();
  });
});

describe("toSetRulesInput", () => {
  it("sends only the day, the minutes and the flag, not ids", () => {
    const input = toSetRulesInput([{ id: "r1", dayOfWeek: 1, startMinute: 540, endMinute: 720, isActive: false }, rule(2, 600, 660)]);
    expect(input).toEqual({
      rules: [
        { dayOfWeek: 1, startMinute: 540, endMinute: 720, isActive: false },
        { dayOfWeek: 2, startMinute: 600, endMinute: 660, isActive: true },
      ],
    });
  });
});
