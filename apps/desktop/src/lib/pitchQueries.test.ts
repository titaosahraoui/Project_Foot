import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { invalidateGameOptionQueries, invalidateOperatingHoursQueries, invalidatePitchQueries } from "./pitchQueries";
import { queryKeys } from "./queryKeys";

const stale = (qc: QueryClient, k: readonly unknown[]) => qc.getQueryState(k)?.isInvalidated === true;

describe("invalidatePitchQueries", () => {
  it("refreshes the edited Pitch and the one Pitch list, and no other Pitch", async () => {
    const qc = new QueryClient();
    for (const k of [queryKeys.pitch("p1"), queryKeys.pitch("p2"), queryKeys.myPitches(), queryKeys.viewerActionQueue()]) {
      qc.setQueryData(k, {});
    }

    await invalidatePitchQueries(qc, "p1");

    expect(stale(qc, queryKeys.pitch("p1"))).toBe(true);
    expect(stale(qc, queryKeys.myPitches())).toBe(true);
    expect(stale(qc, queryKeys.pitch("p2"))).toBe(false);
    expect(stale(qc, queryKeys.viewerActionQueue())).toBe(false);
  });
});

describe("invalidateGameOptionQueries", () => {
  it("refreshes the Pitch's options, the Pitch and the Pitch list", async () => {
    const qc = new QueryClient();
    for (const k of [queryKeys.pitchGameOptions("p1"), queryKeys.pitch("p1"), queryKeys.myPitches(), queryKeys.operatingHours("p1")]) {
      qc.setQueryData(k, {});
    }

    await invalidateGameOptionQueries(qc, "p1");

    expect(stale(qc, queryKeys.pitchGameOptions("p1"))).toBe(true);
    expect(stale(qc, queryKeys.pitch("p1"))).toBe(true);
    expect(stale(qc, queryKeys.myPitches())).toBe(true);
    expect(stale(qc, queryKeys.operatingHours("p1"))).toBe(false);
  });
});

describe("invalidateOperatingHoursQueries", () => {
  it("refreshes the rules and the Pitch, not the Pitch list", async () => {
    const qc = new QueryClient();
    for (const k of [queryKeys.operatingHours("p1"), queryKeys.pitch("p1"), queryKeys.myPitches()]) qc.setQueryData(k, {});

    await invalidateOperatingHoursQueries(qc, "p1");

    expect(stale(qc, queryKeys.operatingHours("p1"))).toBe(true);
    expect(stale(qc, queryKeys.pitch("p1"))).toBe(true);
    expect(stale(qc, queryKeys.myPitches())).toBe(false);
  });
});
