import { describe, expect, it } from "vitest";
import { nextScheduledMatch, nextScheduledMatches } from "./next-match";

describe("nextScheduledMatch", () => {
  const cancelled = { id: "a", status: "CANCELLED", startAt: "2026-12-12T18:00:00Z" };
  const later = { id: "c", status: "SCHEDULED", startAt: "2026-12-20T18:00:00Z" };
  const scheduled = { id: "b", status: "SCHEDULED", startAt: "2026-12-17T18:00:00Z" };

  it("skips a cancelled match and picks the earliest scheduled one", () => {
    expect(nextScheduledMatch([cancelled, later, scheduled])).toBe(scheduled);
  });

  it("returns nothing when no match is scheduled", () => {
    expect(nextScheduledMatch([cancelled])).toBeUndefined();
  });
});

describe("nextScheduledMatches", () => {
  it("lists the earliest scheduled matches first, up to the count", () => {
    const later = { id: "b", status: "SCHEDULED", startAt: "2026-12-14T18:00:00Z" };
    const sooner = { id: "a", status: "SCHEDULED", startAt: "2026-12-12T18:00:00Z" };
    const cancelled = { id: "c", status: "CANCELLED", startAt: "2026-12-11T18:00:00Z" };
    const last = { id: "d", status: "SCHEDULED", startAt: "2026-12-20T18:00:00Z" };
    expect(nextScheduledMatches([later, cancelled, last, sooner], 2).map((m) => m.id)).toEqual(["a", "b"]);
    expect(nextScheduledMatches([cancelled], 2)).toEqual([]);
  });
});
