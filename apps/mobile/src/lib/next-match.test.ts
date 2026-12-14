import { describe, expect, it } from "vitest";
import { nextScheduledMatch } from "./next-match";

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
