import { describe, expect, it } from "vitest";
import { OUTCOME_OPTIONS, responseCountdown, sortByResponseDeadline } from "./bookingPresentation";

const now = new Date("2026-08-23T12:00:00.000Z");
const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();

describe("responseCountdown", () => {
  it("says the deadline expired once it has passed", () => {
    expect(responseCountdown(at(-1), now)).toEqual({ label: "Deadline Expired", tone: "expired", isExpired: true });
    expect(responseCountdown(at(0), now).isExpired).toBe(true);
  });
  it("counts hours and minutes under 2 hours", () => {
    expect(responseCountdown(at(95), now)).toMatchObject({ label: "1h 35m left to respond", tone: "urgent" });
  });
  it("counts only minutes under one hour", () => {
    expect(responseCountdown(at(45), now).label).toBe("45m left to respond");
  });
  it("counts whole hours from 2 hours up", () => {
    expect(responseCountdown(at(150), now).label).toBe("2h left to respond");
    expect(responseCountdown(at(150), now).tone).toBe("urgent");
    expect(responseCountdown(at(5 * 60), now)).toMatchObject({ label: "5h left to respond", tone: "normal" });
  });
});

describe("OUTCOME_OPTIONS", () => {
  it("describes a late cancellation as within six hours, as docs/design.md says", () => {
    const late = OUTCOME_OPTIONS.find((o) => o.value === "LATE_CANCELLATION");
    expect(late?.label).toBe("LATE_CANCELLATION (Cancelled within 6h)");
    expect(OUTCOME_OPTIONS.map((o) => o.label).join(" ")).not.toContain("2h");
  });
  it("offers the four outcomes", () => {
    expect(OUTCOME_OPTIONS.map((o) => o.value)).toEqual([
      "COMPLETED",
      "NO_SHOW",
      "LATE_CANCELLATION",
      "EXCLUDED_OWNER_CANCELLATION",
    ]);
  });
});

describe("sortByResponseDeadline", () => {
  it("puts the most urgent deadline first without changing the input", () => {
    const items = [
      { id: "late", ownerResponseDeadline: "2026-08-23T15:00:00.000Z" },
      { id: "soon", ownerResponseDeadline: "2026-08-23T12:30:00.000Z" },
      { id: "mid", ownerResponseDeadline: "2026-08-23T13:00:00.000Z" },
    ];
    expect(sortByResponseDeadline(items).map((i) => i.id)).toEqual(["soon", "mid", "late"]);
    expect(items[0]?.id).toBe("late");
  });
});
