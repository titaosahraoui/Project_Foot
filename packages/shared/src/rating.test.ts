import { describe, expect, it } from "vitest";
import {
  PLACEMENT_MATCHES,
  STARTING_ELO,
  applyVerifiedResultInputSchema,
  leaderboardEntrySchema,
  leaderboardQuerySchema,
  paginatedLeaderboardSchema,
  paginatedRatingHistorySchema,
  playerRatingSummarySchema,
  ratingHistoryEntrySchema,
  teamRatingSummarySchema,
} from "./rating";

describe("rating schemas (M12-T02)", () => {
  it("validates TeamRatingSummary", () => {
    const valid = {
      teamId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      rating: 1200,
      matchesPlayed: 10,
      wins: 6,
      draws: 2,
      losses: 2,
    };
    expect(teamRatingSummarySchema.parse(valid)).toEqual(valid);
  });

  it("validates RatingHistoryEntry", () => {
    const valid = {
      id: "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
      teamId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      opponentTeamId: "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
      matchId: "d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44",
      ratingBefore: 1200,
      expectedScore: 0.9091,
      actualScore: 1.0,
      ratingChange: 3,
      ratingAfter: 1203,
      createdAt: new Date().toISOString(),
    };
    const parsed = ratingHistoryEntrySchema.parse(valid);
    expect(parsed.id).toBe(valid.id);
    expect(parsed.ratingChange).toBe(3);
    expect(parsed.expectedScore).toBe(0.9091);
  });

  it("validates LeaderboardEntry and PaginatedLeaderboard", () => {
    const entry = {
      rank: 1,
      team: {
        id: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        name: "FC Hydra",
        memberCount: 7,
      },
      rating: 1420,
      matchesPlayed: 12,
      wins: 10,
      draws: 1,
      losses: 1,
      reliability: {
        teamId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        completed: 10,
        lateCancellations: 0,
        noShows: 0,
        resolvedCount: 10,
        earnedQuarterPoints: 40,
        percentage: 100,
        updatedAt: new Date().toISOString(),
        label: "RELIABLE",
      },
    };
    expect(leaderboardEntrySchema.parse(entry).rank).toBe(1);

    const paginated = {
      items: [entry],
      total: 1,
      page: 1,
      pageSize: 20,
    };
    expect(paginatedLeaderboardSchema.parse(paginated).total).toBe(1);
  });

  it("validates LeaderboardQuery defaults", () => {
    const q = leaderboardQuerySchema.parse({});
    expect(q.page).toBe(1);
    expect(q.pageSize).toBe(20);
    expect(q.area).toBe("algiers");
  });

  it("validates applyVerifiedResultInputSchema", () => {
    const input = {
      matchId: "d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44",
      homeTeamId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      awayTeamId: "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
      homeScore: 2,
      awayScore: 1,
      verificationMethod: "UNANIMOUS",
    };
    // Without Lineups, nobody is rated.
    expect(applyVerifiedResultInputSchema.parse(input)).toEqual({
      ...input,
      homePlayerIds: [],
      awayPlayerIds: [],
    });
    const withLineups = { ...input, homePlayerIds: ["player-1"], awayPlayerIds: ["player-2"] };
    expect(applyVerifiedResultInputSchema.parse(withLineups)).toEqual(withLineups);

    expect(() =>
      applyVerifiedResultInputSchema.parse({
        ...input,
        homeScore: -1,
      }),
    ).toThrow();

    expect(() =>
      applyVerifiedResultInputSchema.parse({
        ...input,
        verificationMethod: "INVALID_METHOD",
      }),
    ).toThrow();
  });
});

describe("Player rating (Spec 17)", () => {
  const userId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";

  it("starts at 1000 and shows after four rated matches", () => {
    expect(STARTING_ELO).toBe(1000);
    expect(PLACEMENT_MATCHES).toBe(4);
  });

  it("validates a placed Player and a Player in Placement", () => {
    const placed = { userId, elo: 1040, division: 4, ratedMatches: 9 };
    const inPlacement = { userId, elo: null, division: null, ratedMatches: 2 };
    expect(playerRatingSummarySchema.parse(placed)).toEqual(placed);
    expect(playerRatingSummarySchema.parse(inPlacement)).toEqual(inPlacement);
  });

  it("refuses an unknown Division and a negative match count", () => {
    const placed = { userId, elo: 1040, division: 4, ratedMatches: 9 };
    expect(
      playerRatingSummarySchema.safeParse({ ...placed, division: 7 }).success,
    ).toBe(false);
    expect(
      playerRatingSummarySchema.safeParse({ ...placed, ratedMatches: -1 })
        .success,
    ).toBe(false);
  });
});
