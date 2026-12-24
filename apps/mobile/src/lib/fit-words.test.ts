import type { RecommendationExplanation } from "@footconnect/shared";
import { expect, it } from "vitest";
import { describeFit } from "./fit-words";

const fit: RecommendationExplanation = {
  eloDifference: 0,
  strengthDifference: 0,
  distanceKm: 0,
  format: "FIVE_A_SIDE",
  overlapMinutes: 120,
  opponentReliability: null,
  eloScore: 1,
  distanceScore: 1,
};

it("explains the fit in words", () => {
  expect(describeFit({ ...fit, strengthDifference: 37, distanceKm: 3.2, overlapMinutes: 120 }, 120)).toBe(
    "Close in level (Strength within 40), 3 km away, same Format and time",
  );
  expect(describeFit({ ...fit, strengthDifference: 120, distanceKm: 0.4, overlapMinutes: 60 }, 120)).toBe(
    "Strength 120 apart, under 1 km away, same Format, 60 min of your window",
  );
});

it("rounds a small level gap up to at least 10", () => {
  expect(describeFit({ ...fit, strengthDifference: 0, distanceKm: 1 }, 120)).toBe(
    "Close in level (Strength within 10), 1 km away, same Format and time",
  );
});

it("is close in level up to a gap of 100", () => {
  expect(describeFit({ ...fit, strengthDifference: 100 }, 120)).toContain("Close in level (Strength within 100)");
  expect(describeFit({ ...fit, strengthDifference: 101 }, 120)).toContain("Strength 101 apart");
});

it("goes by Strength, not by the Team Elo gap, which picks nobody", () => {
  expect(describeFit({ ...fit, eloDifference: 180, strengthDifference: 20 }, 120)).toContain("Strength within 20");
});

it("explains the Team Elo gap against an API that sends no Strength", () => {
  const { strengthDifference: _, ...older } = fit;
  expect(describeFit({ ...older, eloDifference: -37 }, 120)).toContain("Close in level (Elo within 40)");
  expect(describeFit({ ...older, eloDifference: 180 }, 120)).toContain("Elo 180 apart");
});
