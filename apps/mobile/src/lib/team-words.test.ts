import type { TeamReliabilitySummary } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { rankWords, ratingChangeSentence, recordWords, reliabilityWords } from "./team-words";

const reliability: TeamReliabilitySummary = {
  teamId: "11111111-1111-4111-8111-111111111111",
  completed: 0,
  lateCancellations: 0,
  noShows: 0,
  resolvedCount: 12,
  earnedQuarterPoints: 44,
  percentage: 0,
  updatedAt: "2026-12-10T12:00:00Z",
  label: "RELIABLE",
};

describe("team words", () => {
  it("words the last rating change", () => {
    expect(ratingChangeSentence({ ratingChange: -1, actualScore: 0.5, opponent: { name: "Casbah United" } })).toBe(
      "−1 Elo after the draw with Casbah United",
    );
    expect(ratingChangeSentence({ ratingChange: 12, actualScore: 1, opponent: { name: "Ben Aknoun Tigers" } })).toBe(
      "+12 Elo after the win against Ben Aknoun Tigers",
    );
    expect(ratingChangeSentence({ ratingChange: -9, actualScore: 0, opponent: { name: "Kouba Stars" } })).toBe(
      "−9 Elo after the loss to Kouba Stars",
    );
  });

  it("reads a rating history entry as the API sends it", () => {
    expect(ratingChangeSentence({ ratingChange: 3, actualScore: "0.5" })).toBe("+3 Elo after the draw");
  });

  it("words reliability with its counts", () => {
    expect(reliabilityWords({ ...reliability, percentage: 92, completed: 11, lateCancellations: 1, noShows: 0 })).toEqual({
      headline: "92% reliable",
      detail: "11 played · 1 late cancellation · 0 no-shows",
    });
    expect(reliabilityWords(null)).toEqual({ headline: "New Team", detail: "No completed match yet" });
  });

  it("writes the record and the rank", () => {
    expect(recordWords({ wins: 7, draws: 2, losses: 1 })).toEqual({ text: "7 W · 2 D · 1 L", label: "7 wins, 2 draws, 1 loss" });
    expect(rankWords(3)).toBe("No. 3 in Algiers");
    expect(rankWords(null)).toBe("Not ranked yet");
  });
});
