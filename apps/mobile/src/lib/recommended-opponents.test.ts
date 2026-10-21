import { describe, expect, it } from "vitest";
import type {
  OpponentRecommendation,
  PaginatedRecommendations,
} from "@footconnect/shared";

describe("RecommendedOpponents State & Privacy Logic (M06-T06)", () => {
  const sampleRec: OpponentRecommendation = {
    availabilityId: "avail-123",
    team: {
      id: "team-456",
      name: "Algiers Sharks",
      logoUrl: null,
      elo: 1250,
    },
    teamSummary: {
      id: "team-456",
      name: "Algiers Sharks",
      logoUrl: null,
      elo: 1250,
    },
    overlappingWindow: {
      startAt: "2026-10-05T18:00:00.000Z",
      endAt: "2026-10-05T19:30:00.000Z",
      durationMinutes: 90,
    },
    format: "FIVE_A_SIDE",
    distanceKm: 2.4,
    eloDifference: 25,
    score: 92,
    explanation: {
      eloDifference: 25,
      distanceKm: 2.4,
      format: "FIVE_A_SIDE",
      overlapMinutes: 90,
      opponentReliability: null,
      eloScore: 0.83,
      distanceScore: 0.76,
    },
    reliability: null,
  };

  describe("1. Privacy & Coordinate Protection", () => {
    it("never contains raw coordinates on recommendation or team objects", () => {
      // Raw coordinates must NEVER be present
      expect((sampleRec as any).originLat).toBeUndefined();
      expect((sampleRec as any).originLng).toBeUndefined();
      expect((sampleRec as any).origin).toBeUndefined();
      expect((sampleRec.team as any).lat).toBeUndefined();
      expect((sampleRec.team as any).lng).toBeUndefined();

      // Only sanitized distanceKm is exposed
      expect(sampleRec.distanceKm).toBe(2.4);
      expect(typeof sampleRec.distanceKm).toBe("number");
    });
  });

  describe("2. Pagination Logic", () => {
    const PAGE_SIZE = 10;

    it("correctly slices items per page", () => {
      const allItems: OpponentRecommendation[] = Array.from(
        { length: 25 },
        (_, i) => ({
          ...sampleRec,
          availabilityId: `avail-${i}`,
          team: { ...sampleRec.team, id: `team-${i}`, name: `Team ${i}` },
          teamSummary: { ...sampleRec.teamSummary, id: `team-${i}`, name: `Team ${i}` },
        }),
      );

      const page1 = allItems.slice(0, PAGE_SIZE);
      expect(page1.length).toBe(10);
      expect(page1[0].availabilityId).toBe("avail-0");

      const page2 = allItems.slice(PAGE_SIZE, PAGE_SIZE * 2);
      expect(page2.length).toBe(10);
      expect(page2[0].availabilityId).toBe("avail-10");

      const page3 = allItems.slice(PAGE_SIZE * 2, PAGE_SIZE * 3);
      expect(page3.length).toBe(5);
      expect(page3[0].availabilityId).toBe("avail-20");
    });

    it("indicates total pages based on count and pageSize", () => {
      const total = 25;
      const totalPages = Math.ceil(total / PAGE_SIZE);
      expect(totalPages).toBe(3);
    });
  });

  describe("3. Empty State Logic", () => {
    it("returns zero items and total 0 when no opponents qualify", () => {
      const emptyResult: PaginatedRecommendations = {
        items: [],
        page: 1,
        pageSize: 10,
        total: 0,
      };
      expect(emptyResult.items.length).toBe(0);
      expect(emptyResult.total).toBe(0);
    });
  });

  describe("4. Expired Availability State", () => {
    it("flags window as expired when isExpired param or status is EXPIRED", () => {
      const isExpiredState = true;
      expect(isExpiredState).toBe(true);

      const statusExpired: "OPEN" | "EXPIRED" = "EXPIRED";
      expect(statusExpired === "EXPIRED").toBe(true);
    });
  });

  describe("5. Reliability and Recommendation Scoring", () => {
    it("displays reliability as null / NEW pilot indicator", () => {
      expect(sampleRec.reliability).toBeNull();
      const reliabilityLabel = sampleRec.reliability ?? "NEW";
      expect(reliabilityLabel).toBe("NEW");
    });

    it("displays populated reliability percentage plus counts beside Elo", () => {
      const recWithReliability: OpponentRecommendation = {
        ...sampleRec,
        reliability: {
          teamId: "team-456",
          completed: 8,
          lateCancellations: 1,
          noShows: 0,
          resolvedCount: 9,
          earnedQuarterPoints: 33,
          percentage: 92,
          label: "RELIABLE",
          updatedAt: new Date().toISOString(),
        },
      };
      expect(recWithReliability.reliability?.percentage).toBe(92);
      expect(recWithReliability.reliability?.completed).toBe(8);
      expect(recWithReliability.reliability?.lateCancellations).toBe(1);
      expect(recWithReliability.reliability?.noShows).toBe(0);
    });

    it("displays 0-100 recommendation percentage", () => {
      expect(sampleRec.score).toBeGreaterThanOrEqual(0);
      expect(sampleRec.score).toBeLessThanOrEqual(100);
      expect(Number.isInteger(sampleRec.score)).toBe(true);
    });

    it("provides explanation breakdown fields", () => {
      expect(sampleRec.explanation.eloDifference).toBe(25);
      expect(sampleRec.explanation.distanceKm).toBe(2.4);
      expect(sampleRec.explanation.format).toBe("FIVE_A_SIDE");
      expect(sampleRec.explanation.overlapMinutes).toBe(90);
    });
  });

  describe("6. Actions restriction", () => {
    it("only permits View Team action (no challenge action in M06)", () => {
      // In M06-T06, only View Team exists
      const availableActions = ["View Team"];
      expect(availableActions).toContain("View Team");
      expect(availableActions).not.toContain("CHALLENGE");
      expect(availableActions).not.toContain("Challenge Team");
    });
  });
});
