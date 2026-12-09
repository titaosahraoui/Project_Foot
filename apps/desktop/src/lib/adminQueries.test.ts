import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { invalidateAdminPitchOwners } from "./adminQueries";
import { queryKeys } from "./queryKeys";

const stale = (qc: QueryClient, k: readonly unknown[]) => qc.getQueryState(k)?.isInvalidated === true;

describe("invalidateAdminPitchOwners", () => {
  it("refreshes the Pitch Owners list under the parity key and leaves other queries alone", async () => {
    const qc = new QueryClient();
    const pitchOwnersKey = queryKeys.adminPitchOwners();
    expect(pitchOwnersKey).toEqual(["admin-pitch-owners"]);

    for (const k of [pitchOwnersKey, queryKeys.myPitches(), queryKeys.viewerActionQueue()]) {
      qc.setQueryData(k, {});
    }

    await invalidateAdminPitchOwners(qc);

    expect(stale(qc, pitchOwnersKey)).toBe(true);
    expect(stale(qc, queryKeys.myPitches())).toBe(false);
    expect(stale(qc, queryKeys.viewerActionQueue())).toBe(false);
  });
});
