import type { RecommendationExplanation } from "@footconnect/shared";
import { expect, it } from "vitest";
import { describeFit } from "./fit-words";

const fit: RecommendationExplanation = {
  eloDifference: 0,
  distanceKm: 0,
  format: "FIVE_A_SIDE",
  overlapMinutes: 120,
  opponentReliability: null,
  eloScore: 1,
  distanceScore: 1,
};

it("explains the fit in words", () => {
  expect(describeFit({ ...fit, eloDifference: -37, distanceKm: 3.2, overlapMinutes: 120 }, 120)).toBe(
    "Close in level (Elo within 40), 3 km away, same Format and time",
  );
  expect(describeFit({ ...fit, eloDifference: 180, distanceKm: 0.4, overlapMinutes: 60 }, 120)).toBe(
    "Elo 180 apart, under 1 km away, same Format, 60 min of your window",
  );
});

it("rounds a small level gap up to at least 10", () => {
  expect(describeFit({ ...fit, eloDifference: 0, distanceKm: 1 }, 120)).toBe(
    "Close in level (Elo within 10), 1 km away, same Format and time",
  );
});
