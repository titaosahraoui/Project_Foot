import { describe, expect, it } from "vitest";
import { cityChoice, leaderboardView, pinnedRow, podium, standingLines } from "./leaderboard-view";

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

const row = (rank: number, name: string, rating: number) => ({ rank, team: { id: name, name }, rating });
const board = [
  row(1, "Hussein Dey Lions", 1290),
  row(2, "Kouba Stars", 1262),
  row(3, "Atlas Hydra FC", 1236),
  row(4, "Bab El Oued Club", 1215),
];

describe("cityChoice", () => {
  const open = ["ORAN", "ALGIERS", "BLIDA"] as const;

  it("opens on the Team's home city, among the open cities in one fixed order", () => {
    expect(cityChoice({ openCities: open, team: { city: "ORAN" }, chosen: null })).toEqual({
      cities: ["ALGIERS", "BLIDA", "ORAN"],
      city: "ORAN",
      isHome: true,
    });
  });

  it("follows the viewer to another city, which isn't their Team's", () => {
    expect(cityChoice({ openCities: open, team: { city: "ORAN" }, chosen: "BLIDA" })).toMatchObject({
      city: "BLIDA",
      isHome: false,
    });
  });

  it("opens on the first open city without a Team, and is nobody's home", () => {
    expect(cityChoice({ openCities: open, team: undefined, chosen: null })).toMatchObject({
      city: "ALGIERS",
      isHome: false,
    });
  });

  it("is Algiers alone on an API from before cities", () => {
    expect(cityChoice({ openCities: undefined, team: {}, chosen: null })).toEqual({
      cities: ["ALGIERS"],
      city: "ALGIERS",
      isHome: true,
    });
  });

  it("keeps the Team's home city when it isn't open", () => {
    expect(cityChoice({ openCities: ["ALGIERS"], team: { city: "ORAN" }, chosen: null })).toMatchObject({
      cities: ["ALGIERS", "ORAN"],
      city: "ORAN",
    });
  });
});

describe("standingLines", () => {
  it("gives the Elo to the Team above and ahead of the Team below", () => {
    expect(standingLines(board, 2, "ALGIERS")).toEqual([
      "26 Elo to No. 2, Kouba Stars",
      "21 Elo ahead of No. 4, Bab El Oued Club",
    ]);
  });

  it("is top of its city in first place", () => {
    expect(standingLines(board, 0, "ORAN")).toEqual(["Top of Oran", "28 Elo ahead of No. 2, Kouba Stars"]);
  });

  it("says level when the Elo is the same", () => {
    expect(standingLines([row(1, "A", 1200), row(2, "B", 1200)], 1, "ALGIERS")).toEqual(["Level with No. 1, A"]);
  });

  it("has no Team below in last place", () => {
    expect(standingLines(board, 3, "ALGIERS")).toEqual(["21 Elo to No. 3, Atlas Hydra FC"]);
  });

  it("has no gaps for an Unranked Team, or one below the rows loaded", () => {
    expect(standingLines(board, null, "ALGIERS")).toEqual([]);
  });
});

describe("pinnedRow", () => {
  const base = { rows: board, hasTeam: true, unranked: false, viewerVisible: false, rank: 3 };

  it("pins your row with its rank when it is off screen", () => {
    expect(pinnedRow({ ...base, viewerIndex: 2 })).toEqual({ rank: 3, note: null });
  });

  it("pins nothing while your row is on screen", () => {
    expect(pinnedRow({ ...base, viewerIndex: 2, viewerVisible: true })).toBeNull();
  });

  it("pins nothing without a Team", () => {
    expect(pinnedRow({ ...base, hasTeam: false, viewerIndex: null })).toBeNull();
  });

  it("uses the Team's Rank when it is below the rows loaded", () => {
    expect(pinnedRow({ ...base, viewerIndex: null, rank: 140 })).toEqual({ rank: 140, note: null });
  });

  it("pins an Unranked Team with words instead of a rank", () => {
    expect(pinnedRow({ ...base, viewerIndex: null, unranked: true, rank: null })).toEqual({
      rank: null,
      note: "Unranked · Ranked after its first verified match",
    });
  });

  it("says where a ranked Team is when its Rank hasn't loaded", () => {
    expect(pinnedRow({ ...base, viewerIndex: null, rank: null })).toEqual({
      rank: null,
      note: "Below the Teams shown",
    });
  });
});

describe("podium", () => {
  it("stands the top three as 2, 1, 3", () => {
    expect(podium(board).map((r) => r.rank)).toEqual([2, 1, 3]);
  });

  it("stands fewer when fewer Teams are ranked", () => {
    expect(podium(board.slice(0, 2)).map((r) => r.rank)).toEqual([2, 1]);
    expect(podium(board.slice(0, 1)).map((r) => r.rank)).toEqual([1]);
    expect(podium([])).toEqual([]);
  });
});
