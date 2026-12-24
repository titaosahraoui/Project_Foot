import { distanceWords } from "./place-words";
import type { RecommendationExplanation } from "@footconnect/shared";

const CLOSE_IN_LEVEL = 100;

/**
 * "Close in level (Strength within 40), 3 km away, same Format and time": why an opponent fits the
 * window. An API that sends no Strength picked it by Team Elo, so the words say Elo.
 */
export function describeFit(e: RecommendationExplanation, windowMinutes: number): string {
  const [unit, difference] =
    e.strengthDifference === undefined ? ["Elo", e.eloDifference] : ["Strength", e.strengthDifference];
  const gap = Math.abs(difference);
  const level =
    gap <= CLOSE_IN_LEVEL
      ? `Close in level (${unit} within ${Math.max(10, Math.ceil(gap / 10) * 10)})`
      : `${unit} ${Math.round(gap)} apart`;
  const time =
    e.overlapMinutes >= windowMinutes ? "same Format and time" : `same Format, ${e.overlapMinutes} min of your window`;
  return `${level}, ${distanceWords(e.distanceKm)}, ${time}`;
}
