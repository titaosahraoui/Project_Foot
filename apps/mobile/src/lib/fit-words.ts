import type { RecommendationExplanation } from "@footconnect/shared";

const CLOSE_IN_LEVEL_ELO = 100;

/** "Close in level (Elo within 40), 3 km away, same Format and time": why an opponent fits the window. */
export function describeFit(e: RecommendationExplanation, windowMinutes: number): string {
  const gap = Math.abs(e.eloDifference);
  const level =
    gap <= CLOSE_IN_LEVEL_ELO
      ? `Close in level (Elo within ${Math.max(10, Math.ceil(gap / 10) * 10)})`
      : `Elo ${Math.round(gap)} apart`;
  const distance = e.distanceKm < 1 ? "under 1 km away" : `${Math.round(e.distanceKm)} km away`;
  const time =
    e.overlapMinutes >= windowMinutes ? "same Format and time" : `same Format, ${e.overlapMinutes} min of your window`;
  return `${level}, ${distance}, ${time}`;
}
