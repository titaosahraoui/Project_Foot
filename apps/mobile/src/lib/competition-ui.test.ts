import { describe, expect, it } from "vitest";
import {
  formatRatingMovement,
  formatVerificationMethod,
  getCityRankDisplay,
  getReliabilityBadgeInfo,
} from "./competition-ui";

describe("Competition UI Utilities (M12-T05)", () => {
  // Scenario 1: No Team Check
  describe("Manual Check Scenario: No Team", () => {
    it("handles null teamId gracefully by returning UNRANKED", () => {
      const mockLeaderboard = [{ rank: 1, team: { id: "some-team" } }];
      const rank = getCityRankDisplay(null, mockLeaderboard, "ALGIERS");
      expect(rank.isRanked).toBe(false);
      expect(rank.rank).toBeNull();
      expect(rank.displayText).toBe("UNRANKED");
      expect(rank.subtext).toBe("Play 1 match to enter Algiers standings");
    });

    it("handles null reliability when no team exists", () => {
      const rel = getReliabilityBadgeInfo(null);
      expect(rel.isNew).toBe(true);
      expect(rel.label).toBe("NEW");
      expect(rel.badgeText).toBe("NEW RELIABILITY");
      expect(rel.tone).toBe("neutral");
      expect(rel.description).toBe("100% baseline trust (New team)");
    });
  });

  // Scenario 2: New Team Check
  describe("Manual Check Scenario: New Team", () => {
    const mockLeaderboard = [
      { rank: 1, team: { id: "veteran-team-1" } },
      { rank: 2, team: { id: "veteran-team-2" } },
    ];

    it("excludes new team with 0 matches from leaderboard and shows UNRANKED", () => {
      const rank = getCityRankDisplay("new-team-id", mockLeaderboard, "ORAN");
      expect(rank.isRanked).toBe(false);
      expect(rank.displayText).toBe("UNRANKED");
      expect(rank.subtext).toBe("Play 1 match to enter Oran standings");
    });

    it("displays NEW reliability for new team with 0 matches", () => {
      const rel = getReliabilityBadgeInfo({
        label: "NEW",
        percentage: null,
        completed: 0,
        lateCancellations: 0,
        noShows: 0,
      });
      expect(rel.isNew).toBe(true);
      expect(rel.label).toBe("NEW");
      expect(rel.badgeText).toBe("NEW RELIABILITY");
      expect(rel.tone).toBe("neutral");
    });
  });

  // Scenario 3: Ranked Team Check
  describe("Manual Check Scenario: Ranked Team", () => {
    const mockLeaderboard = [
      { rank: 1, team: { id: "alpha-fc" } },
      { rank: 2, team: { id: "el-khelij-fc" } },
      { rank: 3, team: { id: "kouba-knights" } },
    ];

    it("displays a ranked team's verified rank in its city", () => {
      const rank = getCityRankDisplay("el-khelij-fc", mockLeaderboard, "BLIDA");
      expect(rank.isRanked).toBe(true);
      expect(rank.rank).toBe(2);
      expect(rank.displayText).toBe("#2 BLIDA");
      expect(rank.subtext).toBe("Ranked #2 in Blida");
    });

    it("displays established reliability for active team", () => {
      const rel = getReliabilityBadgeInfo({
        percentage: 95,
        completed: 12,
        lateCancellations: 0,
        noShows: 0,
        label: "RELIABLE",
      });
      expect(rel.isNew).toBe(false);
      expect(rel.label).toBe("95%");
      expect(rel.badgeText).toBe("95% RELIABLE");
      expect(rel.tone).toBe("win");
      expect(rel.description).toContain("12 completed");
    });

    it("displays standard rating movement: 1292 → +24 → 1316", () => {
      const movement = formatRatingMovement(1292, 24, 1316);
      expect(movement.movementText).toBe("1292 → +24 → 1316");
      expect(movement.formattedDelta).toBe("+24");
      expect(movement.isPositive).toBe(true);
      expect(movement.tone).toBe("win");
    });
  });

  // Scenario 4: Draw Check
  describe("Manual Check Scenario: Draw", () => {
    it("formats draw with zero delta: 1200 → 0 → 1200 and draw tone", () => {
      const movement = formatRatingMovement(1200, 0, 1200);
      expect(movement.movementText).toBe("1200 → 0 → 1200");
      expect(movement.formattedDelta).toBe("0");
      expect(movement.isZero).toBe(true);
      expect(movement.isPositive).toBe(false);
      expect(movement.isNegative).toBe(false);
      expect(movement.tone).toBe("draw");
    });

    it("formats slight delta in non-equal rating draw", () => {
      // Underdog gains 3 in a draw against favorite
      const underdogMovement = formatRatingMovement(1150, 3, 1153);
      expect(underdogMovement.movementText).toBe("1150 → +3 → 1153");
      expect(underdogMovement.tone).toBe("win");

      // Favorite loses 3 in a draw
      const favoriteMovement = formatRatingMovement(1350, -3, 1347);
      expect(favoriteMovement.movementText).toBe("1350 → -3 → 1347");
      expect(favoriteMovement.tone).toBe("loss");
    });
  });

  // Scenario 5: Upset Check
  describe("Manual Check Scenario: Upset", () => {
    it("formats large gain for underdog winning against heavy favorite", () => {
      // Underdog (1000) beats Favorite (1400) -> +28 delta
      const underdog = formatRatingMovement(1000, 28, 1028);
      expect(underdog.movementText).toBe("1000 → +28 → 1028");
      expect(underdog.formattedDelta).toBe("+28");
      expect(underdog.isPositive).toBe(true);
      expect(underdog.tone).toBe("win");
    });

    it("formats large drop for favorite losing to underdog", () => {
      // Favorite (1400) loses to Underdog (1000) -> -28 delta
      const favorite = formatRatingMovement(1400, -28, 1372);
      expect(favorite.movementText).toBe("1400 → -28 → 1372");
      expect(favorite.formattedDelta).toBe("-28");
      expect(favorite.isNegative).toBe(true);
      expect(favorite.tone).toBe("loss");
    });
  });

  // Scenario 6: Long Team Names Check
  describe("Manual Check Scenario: Long Team Names", () => {
    const longName = "ASSOCIATION SPORTIVE DES JEUNES TALENTS DE BAB EZZOUAR ALGER";

    it("preserves integrity of long team names without runtime formatting errors", () => {
      expect(longName.length).toBeGreaterThan(50);
      const mockLeaderboard = [{ rank: 1, team: { id: "long-name-team", name: longName } }];
      const rank = getCityRankDisplay("long-name-team", mockLeaderboard, "ALGIERS");
      expect(rank.isRanked).toBe(true);
      expect(rank.displayText).toBe("#1 ALGIERS");
    });
  });

  // Result Verification Methods Check
  describe("Verification Methods Display", () => {
    it("formats UNANIMOUS consensus", () => {
      expect(formatVerificationMethod("UNANIMOUS")).toBe("UNANIMOUS CONSENSUS");
    });

    it("formats MAJORITY consensus", () => {
      expect(formatVerificationMethod("MAJORITY")).toBe("MAJORITY (2/3)");
    });

    it("formats CAPTAINS_AGREED method", () => {
      expect(formatVerificationMethod("CAPTAINS_AGREED")).toBe("CAPTAINS AGREED");
    });

    it("formats ADMIN_RESOLVED method", () => {
      expect(formatVerificationMethod("ADMIN_RESOLVED")).toBe("ADMIN ADJUDICATED");
    });

    it("falls back to VERIFIED on missing method", () => {
      expect(formatVerificationMethod(null)).toBe("VERIFIED");
    });
  });
});
