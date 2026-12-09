import { describe, expect, it } from "vitest";
import { parseScheduleSearch, resolveSchedulePitchId } from "./scheduleSearch";

const pitches = [{ id: "pitch-a" }, { id: "pitch-b" }, { id: "pitch-c" }];

describe("resolveSchedulePitchId", () => {
  it("prefers the Pitch chosen on the page", () => {
    expect(resolveSchedulePitchId(pitches, "pitch-c", "pitch-b")).toBe("pitch-c");
  });
  it("falls back to the URL's Pitch", () => {
    expect(resolveSchedulePitchId(pitches, null, "pitch-b")).toBe("pitch-b");
  });
  it("ignores a chosen or URL Pitch the owner no longer has, and uses the first", () => {
    expect(resolveSchedulePitchId(pitches, "gone", "also-gone")).toBe("pitch-a");
  });
  it("is null with no Pitches", () => {
    expect(resolveSchedulePitchId([], "pitch-a", "pitch-a")).toBeNull();
    expect(resolveSchedulePitchId(undefined, null, undefined)).toBeNull();
  });
});

describe("parseScheduleSearch", () => {
  it("keeps a non-empty pitchId", () => {
    expect(parseScheduleSearch({ pitchId: "pitch-a" })).toEqual({ pitchId: "pitch-a" });
  });
  it("drops a missing, empty or non-string pitchId", () => {
    expect(parseScheduleSearch({})).toEqual({});
    expect(parseScheduleSearch({ pitchId: "" })).toEqual({});
    expect(parseScheduleSearch({ pitchId: 42 })).toEqual({});
  });
});
