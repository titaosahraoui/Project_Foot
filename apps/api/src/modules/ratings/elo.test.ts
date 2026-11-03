import { describe, expect, it } from "vitest";
import { calculateEloDelta, expectedScore } from "./elo";

describe("Standard team Elo calculation (M12-T01)", () => {
  describe("expectedScore(rating, opponent)", () => {
    it("returns 0.5 when both ratings are equal", () => {
      expect(expectedScore(1000, 1000)).toBe(0.5);
      expect(expectedScore(1200, 1200)).toBe(0.5);
      expect(expectedScore(2500, 2500)).toBe(0.5);
    });

    it("returns expected score using standard formula 1 / (1 + 10 ** ((opponent - rating) / 400))", () => {
      // 400 points advantage: 1 / (1 + 10 ** (-1)) = 1 / 1.1 ≈ 0.9090909
      const favoriteExp = expectedScore(1400, 1000);
      expect(favoriteExp).toBeCloseTo(1 / 1.1, 5);

      // 400 points deficit: 1 / (1 + 10 ** 1) = 1 / 11 ≈ 0.0909090
      const underdogExp = expectedScore(1000, 1400);
      expect(underdogExp).toBeCloseTo(1 / 11, 5);

      // Complementary property: expectedA + expectedB === 1
      expect(favoriteExp + underdogExp).toBeCloseTo(1.0, 7);
    });

    it("handles high ratings accurately without overflow", () => {
      const expHome = expectedScore(2800, 2600);
      const expAway = expectedScore(2600, 2800);

      expect(expHome).toBeGreaterThan(0.5);
      expect(expAway).toBeLessThan(0.5);
      expect(expHome + expAway).toBeCloseTo(1.0, 7);
    });
  });

  describe("calculateEloDelta(homeRating, awayRating, homeScore, awayScore, kFactor=32)", () => {
    it("handles equal-rating win (home win)", () => {
      const result = calculateEloDelta(1200, 1200, 2, 1);

      expect(result.home.before).toBe(1200);
      expect(result.home.expected).toBe(0.5);
      expect(result.home.actual).toBe(1);
      expect(result.home.delta).toBe(16); // Math.round(32 * (1 - 0.5)) = 16
      expect(result.home.after).toBe(1216);

      expect(result.away.before).toBe(1200);
      expect(result.away.expected).toBe(0.5);
      expect(result.away.actual).toBe(0);
      expect(result.away.delta).toBe(-16); // -homeDelta
      expect(result.away.after).toBe(1184);

      // Zero-sum invariant
      expect(result.home.delta + result.away.delta).toBe(0);
    });

    it("handles equal-rating draw", () => {
      const result = calculateEloDelta(1200, 1200, 1, 1);

      expect(result.home.before).toBe(1200);
      expect(result.home.expected).toBe(0.5);
      expect(result.home.actual).toBe(0.5);
      expect(result.home.delta).toBe(0);
      expect(result.home.after).toBe(1200);

      expect(result.away.before).toBe(1200);
      expect(result.away.expected).toBe(0.5);
      expect(result.away.actual).toBe(0.5);
      expect(result.away.delta).toBe(0);
      expect(result.away.after).toBe(1200);

      expect(result.home.delta + result.away.delta).toBe(0);
    });

    it("handles equal-rating loss (away win)", () => {
      const result = calculateEloDelta(1200, 1200, 0, 3);

      expect(result.home.before).toBe(1200);
      expect(result.home.expected).toBe(0.5);
      expect(result.home.actual).toBe(0);
      expect(result.home.delta).toBe(-16);
      expect(result.home.after).toBe(1184);

      expect(result.away.before).toBe(1200);
      expect(result.away.expected).toBe(0.5);
      expect(result.away.actual).toBe(1);
      expect(result.away.delta).toBe(16);
      expect(result.away.after).toBe(1216);

      expect(result.home.delta + result.away.delta).toBe(0);
    });

    it("handles favorite win with expected small delta", () => {
      // 1400 vs 1000: home expected is ~0.909
      const result = calculateEloDelta(1400, 1000, 3, 0);

      expect(result.home.before).toBe(1400);
      expect(result.home.actual).toBe(1);
      expect(result.away.actual).toBe(0);

      // Math.round(32 * (1 - 0.90909)) = Math.round(2.909) = 3
      expect(result.home.delta).toBe(3);
      expect(result.away.delta).toBe(-3);
      expect(result.home.after).toBe(1403);
      expect(result.away.after).toBe(997);
      expect(result.home.delta + result.away.delta).toBe(0);
    });

    it("handles upset with large delta gain for underdog", () => {
      // 1000 vs 1400: home expected is ~0.0909
      // Home wins 1-0!
      const result = calculateEloDelta(1000, 1400, 1, 0);

      expect(result.home.before).toBe(1000);
      expect(result.home.actual).toBe(1);
      expect(result.away.actual).toBe(0);

      // Math.round(32 * (1 - 0.090909)) = Math.round(29.09) = 29
      expect(result.home.delta).toBe(29);
      expect(result.away.delta).toBe(-29);
      expect(result.home.after).toBe(1029);
      expect(result.away.after).toBe(1371);
      expect(result.home.delta + result.away.delta).toBe(0);
    });

    it("handles zero-score draw correctly (0-0 actual is 0.5)", () => {
      // Equal ratings 0-0
      const equalZeroZero = calculateEloDelta(1000, 1000, 0, 0);
      expect(equalZeroZero.home.actual).toBe(0.5);
      expect(equalZeroZero.away.actual).toBe(0.5);
      expect(equalZeroZero.home.delta).toBe(0);
      expect(equalZeroZero.away.delta).toBe(0);

      // Favorite draws 0-0 against underdog: favorite loses points, underdog gains points
      // Home (1400) expected ~0.909, actual 0.5
      // Math.round(32 * (0.5 - 0.90909)) = Math.round(-13.09) = -13
      const unequalZeroZero = calculateEloDelta(1400, 1000, 0, 0);
      expect(unequalZeroZero.home.actual).toBe(0.5);
      expect(unequalZeroZero.away.actual).toBe(0.5);
      expect(unequalZeroZero.home.delta).toBe(-13);
      expect(unequalZeroZero.away.delta).toBe(13);
      expect(unequalZeroZero.home.after).toBe(1387);
      expect(unequalZeroZero.away.after).toBe(1013);
      expect(unequalZeroZero.home.delta + unequalZeroZero.away.delta).toBe(0);
    });

    it("calculates high ratings accurately without numerical degradation", () => {
      const result = calculateEloDelta(2800, 2750, 3, 2);

      expect(result.home.before).toBe(2800);
      expect(result.away.before).toBe(2750);
      expect(result.home.actual).toBe(1);
      expect(result.away.actual).toBe(0);
      expect(result.home.delta + result.away.delta).toBe(0);
      expect(result.home.after).toBe(2800 + result.home.delta);
      expect(result.away.after).toBe(2750 + result.away.delta);
    });

    it("maintains strict zero-sum rounding symmetry across arbitrary ratings and scores", () => {
      const scenarios = [
        { hr: 1200, ar: 1250, hs: 2, as: 1 },
        { hr: 1350, ar: 1100, hs: 0, as: 4 },
        { hr: 950, ar: 1550, hs: 1, as: 1 },
        { hr: 1800, ar: 1820, hs: 5, as: 3 },
        { hr: 1111, ar: 2222, hs: 0, as: 0 },
        { hr: 1500, ar: 1500, hs: 10, as: 0 },
      ];

      for (const { hr, ar, hs, as } of scenarios) {
        const res = calculateEloDelta(hr, ar, hs, as);
        expect(res.home.delta + res.away.delta).toBe(0);
        expect(res.away.delta).toBe(-res.home.delta);
      }
    });

    it("ensures ratings never become negative", () => {
      // Underdog with very low rating loses
      const homeLow = calculateEloDelta(10, 1500, 0, 5);
      expect(homeLow.home.after).toBeGreaterThanOrEqual(0);

      // Low away rating loses
      const awayLow = calculateEloDelta(1500, 10, 5, 0);
      expect(awayLow.away.after).toBeGreaterThanOrEqual(0);

      // Extreme test: rating 0 loses
      const zeroRating = calculateEloDelta(0, 1200, 0, 1);
      expect(zeroRating.home.after).toBe(0);
      expect(zeroRating.home.after).toBeGreaterThanOrEqual(0);
    });

    it("does not mutate inputs and produces idempotent pure results", () => {
      const homeRating = 1250;
      const awayRating = 1180;
      const homeScore = 3;
      const awayScore = 2;
      const kFactor = 32;

      const res1 = calculateEloDelta(homeRating, awayRating, homeScore, awayScore, kFactor);
      const res2 = calculateEloDelta(homeRating, awayRating, homeScore, awayScore, kFactor);

      expect(homeRating).toBe(1250);
      expect(awayRating).toBe(1180);
      expect(homeScore).toBe(3);
      expect(awayScore).toBe(2);
      expect(kFactor).toBe(32);

      expect(res1).toEqual(res2);
    });

    it("supports custom kFactor", () => {
      const defaultK = calculateEloDelta(1200, 1200, 1, 0); // k=32 -> delta=16
      const halfK = calculateEloDelta(1200, 1200, 1, 0, 16); // k=16 -> delta=8
      const doubleK = calculateEloDelta(1200, 1200, 1, 0, 64); // k=64 -> delta=32

      expect(defaultK.home.delta).toBe(16);
      expect(halfK.home.delta).toBe(8);
      expect(doubleK.home.delta).toBe(32);
    });
  });
});
