import { describe, expect, it } from "vitest";
import { leaderboardView } from "./leaderboard-view";

const entry = (id: string) => ({ team: { id } });

describe("leaderboardView", () => {
  it("marks the viewer's Team", () => {
    const view = leaderboardView([entry("a"), entry("b"), entry("c")], new Set(["b"]), { matchesPlayed: 4 });
    expect(view.rows.map((r) => r.isViewer)).toEqual([false, true, false]);
    expect(view.viewerIndex).toBe(1);
  });

  it("notes when the viewer's Team isn't ranked yet", () => {
    expect(leaderboardView([entry("a")], new Set(["z"]), { matchesPlayed: 0 })).toMatchObject({
      viewerIndex: null,
      viewerUnranked: true,
    });
  });

  it("never calls a ranked Team below the list Unranked", () => {
    expect(leaderboardView([entry("a")], new Set(["z"]), { matchesPlayed: 12 })).toMatchObject({
      viewerIndex: null,
      viewerUnranked: false,
    });
  });

  it("is never Unranked without a Team", () => {
    expect(leaderboardView([entry("a")], new Set(), null)).toMatchObject({
      viewerIndex: null,
      viewerUnranked: false,
    });
  });
});
