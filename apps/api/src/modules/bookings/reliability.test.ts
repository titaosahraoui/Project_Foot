import { describe, expect, it } from "vitest";
import {
  calculateReliability,
  RELIABILITY_MIN_RESOLVED_COUNT,
  RELIABILITY_THRESHOLD_PERCENTAGE,
  type ReliabilityOutcomeInput,
} from "./reliability";

describe("calculateReliability (unit - M10-T02)", () => {
  describe("zero outcomes", () => {
    it("returns label NEW and null percentage when passed an empty array", () => {
      const result = calculateReliability([]);

      expect(result).toEqual({
        label: "NEW",
        percentage: null,
        completed: 0,
        lateCancellations: 0,
        noShows: 0,
        resolvedCount: 0,
        earnedQuarterPoints: 0,
      });
    });

    it("handles null or undefined outcomes input gracefully", () => {
      const fromNull = calculateReliability(null);
      expect(fromNull).toEqual({
        label: "NEW",
        percentage: null,
        completed: 0,
        lateCancellations: 0,
        noShows: 0,
        resolvedCount: 0,
        earnedQuarterPoints: 0,
      });

      const fromUndefined = calculateReliability(undefined);
      expect(fromUndefined).toEqual({
        label: "NEW",
        percentage: null,
        completed: 0,
        lateCancellations: 0,
        noShows: 0,
        resolvedCount: 0,
        earnedQuarterPoints: 0,
      });
    });
  });

  describe("one outcome (< 3 resolved threshold)", () => {
    it("returns label NEW, null percentage, and accurate counts for single COMPLETED outcome", () => {
      const result = calculateReliability([
        { type: "COMPLETED", state: "ACCEPTED" },
      ]);

      expect(result).toEqual({
        label: "NEW",
        percentage: null,
        completed: 1,
        lateCancellations: 0,
        noShows: 0,
        resolvedCount: 1,
        earnedQuarterPoints: 4,
      });
    });

    it("returns label NEW, null percentage, and accurate counts for single LATE_CANCELLATION", () => {
      const result = calculateReliability([
        { type: "LATE_CANCELLATION", state: "ACCEPTED" },
      ]);

      expect(result).toEqual({
        label: "NEW",
        percentage: null,
        completed: 0,
        lateCancellations: 1,
        noShows: 0,
        resolvedCount: 1,
        earnedQuarterPoints: 1,
      });
    });

    it("returns label NEW, null percentage, and accurate counts for single NO_SHOW", () => {
      const result = calculateReliability([
        { type: "NO_SHOW", state: "ACCEPTED" },
      ]);

      expect(result).toEqual({
        label: "NEW",
        percentage: null,
        completed: 0,
        lateCancellations: 0,
        noShows: 1,
        resolvedCount: 1,
        earnedQuarterPoints: 0,
      });
    });

    it("returns label NEW and null percentage when resolvedCount is 2", () => {
      const result = calculateReliability([
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
      ]);

      expect(result).toEqual({
        label: "NEW",
        percentage: null,
        completed: 2,
        lateCancellations: 0,
        noShows: 0,
        resolvedCount: 2,
        earnedQuarterPoints: 8,
      });
    });
  });

  describe("three outcomes (>= 3 resolved threshold)", () => {
    it("computes 100% and RELIABLE for 3 COMPLETED outcomes", () => {
      const result = calculateReliability([
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
      ]);

      expect(result).toEqual({
        label: "RELIABLE",
        percentage: 100,
        completed: 3,
        lateCancellations: 0,
        noShows: 0,
        resolvedCount: 3,
        earnedQuarterPoints: 12,
      });
    });

    it("computes 0% and AT_RISK for 3 NO_SHOW outcomes", () => {
      const result = calculateReliability([
        { type: "NO_SHOW", state: "ACCEPTED" },
        { type: "NO_SHOW", state: "ACCEPTED" },
        { type: "NO_SHOW", state: "ACCEPTED" },
      ]);

      expect(result).toEqual({
        label: "AT_RISK",
        percentage: 0,
        completed: 0,
        lateCancellations: 0,
        noShows: 3,
        resolvedCount: 3,
        earnedQuarterPoints: 0,
      });
    });

    it("computes 25% and AT_RISK for 3 LATE_CANCELLATION outcomes", () => {
      // 3 * 1 = 3 earnedQuarterPoints out of 12 max -> round(100 * 3 / 12) = 25%
      const result = calculateReliability([
        { type: "LATE_CANCELLATION", state: "ACCEPTED" },
        { type: "LATE_CANCELLATION", state: "ACCEPTED" },
        { type: "LATE_CANCELLATION", state: "ACCEPTED" },
      ]);

      expect(result).toEqual({
        label: "AT_RISK",
        percentage: 25,
        completed: 0,
        lateCancellations: 3,
        noShows: 0,
        resolvedCount: 3,
        earnedQuarterPoints: 3,
      });
    });

    it("computes 75% and AT_RISK for 2 COMPLETED + 1 LATE_CANCELLATION", () => {
      // 2 * 4 + 1 = 9 earnedQuarterPoints out of 12 max -> round(100 * 9 / 12) = 75%
      const result = calculateReliability([
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "LATE_CANCELLATION", state: "ACCEPTED" },
      ]);

      expect(result).toEqual({
        label: "AT_RISK",
        percentage: 75,
        completed: 2,
        lateCancellations: 1,
        noShows: 0,
        resolvedCount: 3,
        earnedQuarterPoints: 9,
      });
    });
  });

  describe("mixed outcomes", () => {
    it("correctly aggregates mixed COMPLETED, LATE_CANCELLATION, and NO_SHOW outcomes", () => {
      // 4 completed (16) + 2 late cancellations (2) + 1 no show (0) = 18 points out of 28 max
      // round(100 * 18 / 28) = round(64.2857) = 64%
      const outcomes: ReliabilityOutcomeInput[] = [
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "LATE_CANCELLATION", state: "ACCEPTED" },
        { type: "LATE_CANCELLATION", state: "ACCEPTED" },
        { type: "NO_SHOW", state: "ACCEPTED" },
      ];

      const result = calculateReliability(outcomes);

      expect(result).toEqual({
        label: "AT_RISK",
        percentage: 64,
        completed: 4,
        lateCancellations: 2,
        noShows: 1,
        resolvedCount: 7,
        earnedQuarterPoints: 18,
      });
    });

    it("computes RELIABLE for high-performing mixed outcomes", () => {
      // 5 completed (20) + 1 late cancellation (1) = 21 points out of 24 max
      // round(100 * 21 / 24) = round(87.5) = 88%
      const outcomes: ReliabilityOutcomeInput[] = [
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "LATE_CANCELLATION", state: "ACCEPTED" },
      ];

      const result = calculateReliability(outcomes);

      expect(result).toEqual({
        label: "RELIABLE",
        percentage: 88,
        completed: 5,
        lateCancellations: 1,
        noShows: 0,
        resolvedCount: 6,
        earnedQuarterPoints: 21,
      });
    });

    it("supports string arrays of outcome types", () => {
      const result = calculateReliability([
        "COMPLETED",
        "COMPLETED",
        "COMPLETED",
        "LATE_CANCELLATION",
      ]);

      // 3 * 4 + 1 = 13 out of 16 -> round(100 * 13 / 16) = round(81.25) = 81%
      expect(result).toEqual({
        label: "RELIABLE",
        percentage: 81,
        completed: 3,
        lateCancellations: 1,
        noShows: 0,
        resolvedCount: 4,
        earnedQuarterPoints: 13,
      });
    });
  });

  describe("excluded outcomes (owner cancellations)", () => {
    it("excludes EXCLUDED_OWNER_CANCELLATION from resolvedCount and scoring", () => {
      // 2 completed + 2 EXCLUDED_OWNER_CANCELLATION -> resolvedCount = 2 (< 3), percentage is null, label is NEW
      const outcomes: ReliabilityOutcomeInput[] = [
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "EXCLUDED_OWNER_CANCELLATION", state: "ACCEPTED" },
        { type: "EXCLUDED_OWNER_CANCELLATION", state: "RESOLVED" },
      ];

      const result = calculateReliability(outcomes);

      expect(result).toEqual({
        label: "NEW",
        percentage: null,
        completed: 2,
        lateCancellations: 0,
        noShows: 0,
        resolvedCount: 2,
        earnedQuarterPoints: 8,
      });
    });

    it("does not penalize a team when owner cancels even with many owner cancellation records", () => {
      // 3 completed + 4 owner cancellations -> resolvedCount = 3, 100%, RELIABLE
      const outcomes: ReliabilityOutcomeInput[] = [
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "EXCLUDED_OWNER_CANCELLATION" },
        { type: "EXCLUDED_OWNER_CANCELLATION" },
        { type: "EXCLUDED_OWNER_CANCELLATION" },
        { type: "EXCLUDED_OWNER_CANCELLATION" },
      ];

      const result = calculateReliability(outcomes);

      expect(result).toEqual({
        label: "RELIABLE",
        percentage: 100,
        completed: 3,
        lateCancellations: 0,
        noShows: 0,
        resolvedCount: 3,
        earnedQuarterPoints: 12,
      });
    });
  });

  describe("disputed and unresolved outcomes", () => {
    it("excludes outcomes with state PENDING_RESPONSE", () => {
      // 2 completed accepted + 1 completed pending response -> resolvedCount = 2 (< 3), label NEW
      const outcomes: ReliabilityOutcomeInput[] = [
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "PENDING_RESPONSE" },
      ];

      const result = calculateReliability(outcomes);

      expect(result).toEqual({
        label: "NEW",
        percentage: null,
        completed: 2,
        lateCancellations: 0,
        noShows: 0,
        resolvedCount: 2,
        earnedQuarterPoints: 8,
      });
    });

    it("excludes outcomes with state DISPUTED", () => {
      // 3 completed accepted + 1 no-show disputed -> resolvedCount = 3, percentage = 100, label RELIABLE
      const outcomes: ReliabilityOutcomeInput[] = [
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "NO_SHOW", state: "DISPUTED" },
      ];

      const result = calculateReliability(outcomes);

      expect(result).toEqual({
        label: "RELIABLE",
        percentage: 100,
        completed: 3,
        lateCancellations: 0,
        noShows: 0,
        resolvedCount: 3,
        earnedQuarterPoints: 12,
      });
    });

    it("excludes outcomes with open dispute status even if state is unspecified", () => {
      const outcomes: ReliabilityOutcomeInput[] = [
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        {
          type: "NO_SHOW",
          dispute: { status: "OPEN" },
        },
      ];

      const result = calculateReliability(outcomes);

      expect(result).toEqual({
        label: "NEW",
        percentage: null,
        completed: 2,
        lateCancellations: 0,
        noShows: 0,
        resolvedCount: 2,
        earnedQuarterPoints: 8,
      });
    });

    it("includes outcomes once state becomes RESOLVED (e.g., dispute resolved by admin)", () => {
      const outcomes: ReliabilityOutcomeInput[] = [
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        {
          type: "COMPLETED",
          state: "RESOLVED",
          dispute: { status: "RESOLVED" },
        },
      ];

      const result = calculateReliability(outcomes);

      expect(result).toEqual({
        label: "RELIABLE",
        percentage: 100,
        completed: 3,
        lateCancellations: 0,
        noShows: 0,
        resolvedCount: 3,
        earnedQuarterPoints: 12,
      });
    });
  });

  describe("exact 80 boundary", () => {
    it("evaluates exact 80% as RELIABLE (4 completed + 1 no-show = 16/20)", () => {
      // 4 completed (16) + 1 no show (0) = 16 points out of 20 max
      // 100 * 16 / 20 = 80% exactly
      const outcomes: ReliabilityOutcomeInput[] = [
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "NO_SHOW", state: "ACCEPTED" },
      ];

      const result = calculateReliability(outcomes);

      expect(result.resolvedCount).toBe(5);
      expect(result.earnedQuarterPoints).toBe(16);
      expect(result.percentage).toBe(80);
      expect(result.label).toBe("RELIABLE");
    });

    it("evaluates exact 80% as RELIABLE with larger count (8 completed + 2 no-show = 32/40)", () => {
      // 8 completed (32) + 2 no show (0) = 32 points out of 40 max
      // 100 * 32 / 40 = 80% exactly
      const outcomes: ReliabilityOutcomeInput[] = [
        ...Array(8).fill({ type: "COMPLETED", state: "ACCEPTED" }),
        ...Array(2).fill({ type: "NO_SHOW", state: "ACCEPTED" }),
      ];

      const result = calculateReliability(outcomes);

      expect(result.resolvedCount).toBe(10);
      expect(result.earnedQuarterPoints).toBe(32);
      expect(result.percentage).toBe(80);
      expect(result.label).toBe("RELIABLE");
    });

    it("evaluates 75% as AT_RISK (just below boundary: 3 completed + 1 no-show = 12/16)", () => {
      // 3 completed (12) + 1 no show (0) = 12 points out of 16 max
      // 100 * 12 / 16 = 75%
      const outcomes: ReliabilityOutcomeInput[] = [
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "NO_SHOW", state: "ACCEPTED" },
      ];

      const result = calculateReliability(outcomes);

      expect(result.resolvedCount).toBe(4);
      expect(result.earnedQuarterPoints).toBe(12);
      expect(result.percentage).toBe(75);
      expect(result.label).toBe("AT_RISK");
    });

    it("evaluates 79% (rounded) as AT_RISK (10 completed + 4 late cancellations = 44/56)", () => {
      // 10 completed (40) + 4 late cancellations (4) = 44 points out of 56 max
      // 100 * 44 / 56 = 78.5714...% -> round(78.5714) = 79%
      const outcomes: ReliabilityOutcomeInput[] = [
        ...Array(10).fill({ type: "COMPLETED", state: "ACCEPTED" }),
        ...Array(4).fill({ type: "LATE_CANCELLATION", state: "ACCEPTED" }),
      ];

      const result = calculateReliability(outcomes);

      expect(result.resolvedCount).toBe(14);
      expect(result.earnedQuarterPoints).toBe(44);
      expect(result.percentage).toBe(79);
      expect(result.label).toBe("AT_RISK");
    });

    it("evaluates 81% (rounded) as RELIABLE (just above boundary: 3 completed + 1 late cancellation = 13/16)", () => {
      // 3 completed (12) + 1 late cancellation (1) = 13 points out of 16 max
      // 100 * 13 / 16 = 81.25% -> round(81.25) = 81%
      const outcomes: ReliabilityOutcomeInput[] = [
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "COMPLETED", state: "ACCEPTED" },
        { type: "LATE_CANCELLATION", state: "ACCEPTED" },
      ];

      const result = calculateReliability(outcomes);

      expect(result.resolvedCount).toBe(4);
      expect(result.earnedQuarterPoints).toBe(13);
      expect(result.percentage).toBe(81);
      expect(result.label).toBe("RELIABLE");
    });
  });

  describe("constants and schema contract", () => {
    it("defines threshold constants as specified", () => {
      expect(RELIABILITY_MIN_RESOLVED_COUNT).toBe(3);
      expect(RELIABILITY_THRESHOLD_PERCENTAGE).toBe(80);
    });

    it("ensures counts are always visible even for NEW teams", () => {
      const result = calculateReliability([
        { type: "COMPLETED", state: "ACCEPTED" },
      ]);

      expect(result.completed).toBe(1);
      expect(result.lateCancellations).toBe(0);
      expect(result.noShows).toBe(0);
      expect(result.resolvedCount).toBe(1);
      expect(result.earnedQuarterPoints).toBe(4);
      expect(result.percentage).toBeNull();
      expect(result.label).toBe("NEW");
    });
  });
});
