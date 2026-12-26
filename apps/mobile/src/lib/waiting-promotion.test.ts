import type { PlayerPromotion, WaitingPromotion } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { nextStep, promotionKey } from "./waiting-promotion";

const team = (id: string) => ({ id, name: id, logoUrl: null });
const toGold: PlayerPromotion = {
  kind: "PROMOTION",
  divisionFrom: 3,
  divisionTo: 4,
  eloFrom: 992,
  eloTo: 1007,
  match: { id: "m7", homeTeam: team("a"), awayTeam: team("b"), homeScore: 3, awayScore: 1 },
};
const waiting: WaitingPromotion = { matchNumber: 7, seenMatches: 6, promotion: toGold };
const none = new Set<string>();

describe("nextStep", () => {
  it("plays a waiting Promotion", () => {
    expect(nextStep(waiting, none)).toEqual({ do: "play", promotion: toGold, matchNumber: 7 });
  });

  it("marks unseen matches as seen with nothing waiting, which records a drop", () => {
    expect(nextStep({ ...waiting, promotion: null }, none)).toEqual({ do: "markSeen", matchNumber: 7 });
  });

  it("does nothing with nothing waiting and nothing unseen", () => {
    expect(nextStep({ matchNumber: 7, seenMatches: 7, promotion: null }, none)).toEqual({ do: "nothing" });
    expect(nextStep({ matchNumber: 0, seenMatches: 0, promotion: null }, none)).toEqual({ do: "nothing" });
  });

  describe("after it was shown but marking it seen failed", () => {
    const shown = new Set([promotionKey(toGold)]);

    it("marks it again and doesn't play it again", () => {
      expect(nextStep(waiting, shown)).toEqual({ do: "markSeen", matchNumber: 7 });
    });

    it("still doesn't play it after one more ordinary match", () => {
      const later = { ...waiting, matchNumber: 8, promotion: { ...toGold, eloTo: 1015 } };
      expect(nextStep(later, shown)).toEqual({ do: "markSeen", matchNumber: 8 });
    });

    it("plays a newer Promotion", () => {
      const toPlatinum: PlayerPromotion = { ...toGold, divisionTo: 5, eloTo: 1104, match: { ...toGold.match, id: "m9" } };
      expect(nextStep({ ...waiting, matchNumber: 9, promotion: toPlatinum }, shown)).toMatchObject({ do: "play", matchNumber: 9 });
    });
  });
});
