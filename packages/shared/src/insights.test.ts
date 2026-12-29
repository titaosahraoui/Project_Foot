import { describe, expect, it } from "vitest";
import { insightsQuerySchema } from "./insights";

describe("insightsQuerySchema", () => {
  const accepts = (startDay: string, endDay: string) =>
    insightsQuerySchema.safeParse({ startDay, endDay }).success;

  it("takes one day, and up to 100", () => {
    expect(accepts("2026-01-12", "2026-01-12")).toBe(true);
    expect(accepts("2026-01-01", "2026-04-10")).toBe(true);
    expect(accepts("2026-01-01", "2026-04-11")).toBe(false);
  });

  it("refuses an end before the start, and days that don't exist", () => {
    expect(accepts("2026-01-12", "2026-01-11")).toBe(false);
    expect(accepts("2026-02-01", "2026-02-30")).toBe(false);
    expect(accepts("2026-01-12T00:00:00Z", "2026-01-13")).toBe(false);
  });
});
