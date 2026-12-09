import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { invalidatePitchQueries } from "./pitchQueries";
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
