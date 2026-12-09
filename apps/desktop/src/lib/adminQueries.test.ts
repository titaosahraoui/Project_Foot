import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  invalidateAdminBookingDisputes,
  invalidateAdminMatchDisputes,
  invalidateAdminPitchOwners,
} from "./adminQueries";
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

describe("invalidateAdminBookingDisputes", () => {
  it("invalidates admin-disputes (both filters), admin-team-reliability for the team, and viewer-action-queue", async () => {
    const qc = new QueryClient();
    const openKey = queryKeys.adminDisputes("OPEN");
    const allKey = queryKeys.adminDisputes(undefined);
    const teamKey = queryKeys.adminTeamReliability("team-1");
    const otherTeamKey = queryKeys.adminTeamReliability("team-2");
    const queueKey = queryKeys.viewerActionQueue();
    const unrelatedKey = queryKeys.myPitches();

    expect(openKey).toEqual(["admin-disputes", "OPEN"]);
    expect(allKey).toEqual(["admin-disputes", undefined]);
    expect(teamKey).toEqual(["admin-team-reliability", "team-1"]);

    for (const k of [openKey, allKey, teamKey, otherTeamKey, queueKey, unrelatedKey]) {
      qc.setQueryData(k, {});
    }

    await invalidateAdminBookingDisputes(qc, "team-1");

    expect(stale(qc, openKey)).toBe(true);
    expect(stale(qc, allKey)).toBe(true);
    expect(stale(qc, teamKey)).toBe(true);
    expect(stale(qc, otherTeamKey)).toBe(false);
    expect(stale(qc, queueKey)).toBe(true);
    expect(stale(qc, unrelatedKey)).toBe(false);
  });

  it("still invalidates admin-disputes and viewer-action-queue when no teamId is given", async () => {
    const qc = new QueryClient();
    const openKey = queryKeys.adminDisputes("OPEN");
    const teamKey = queryKeys.adminTeamReliability("team-1");
    const queueKey = queryKeys.viewerActionQueue();

    for (const k of [openKey, teamKey, queueKey]) {
      qc.setQueryData(k, {});
    }

    await invalidateAdminBookingDisputes(qc);

    expect(stale(qc, openKey)).toBe(true);
    expect(stale(qc, teamKey)).toBe(false);
    expect(stale(qc, queueKey)).toBe(true);
  });
});

describe("invalidateAdminMatchDisputes", () => {
  it("invalidates admin-match-disputes (both filters), match-result-status, and match for the match", async () => {
    const qc = new QueryClient();
    const openKey = queryKeys.adminMatchDisputes("OPEN");
    const allKey = queryKeys.adminMatchDisputes(undefined);
    const statusKey = queryKeys.matchResultStatus("match-1");
    const otherStatusKey = queryKeys.matchResultStatus("match-2");
    const matchKey = queryKeys.match("match-1");
    const otherMatchKey = queryKeys.match("match-2");
    const unrelatedKey = queryKeys.viewerActionQueue();

    expect(openKey).toEqual(["admin-match-disputes", "OPEN"]);
    expect(allKey).toEqual(["admin-match-disputes", undefined]);

    for (const k of [openKey, allKey, statusKey, otherStatusKey, matchKey, otherMatchKey, unrelatedKey]) {
      qc.setQueryData(k, {});
    }

    await invalidateAdminMatchDisputes(qc, "match-1");

    expect(stale(qc, openKey)).toBe(true);
    expect(stale(qc, allKey)).toBe(true);
    expect(stale(qc, statusKey)).toBe(true);
    expect(stale(qc, otherStatusKey)).toBe(false);
    expect(stale(qc, matchKey)).toBe(true);
    expect(stale(qc, otherMatchKey)).toBe(false);
    expect(stale(qc, unrelatedKey)).toBe(false);
  });
});
