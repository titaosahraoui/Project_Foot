import type { MatchDetail, PlayerPromotion } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { matchDivisionLine, promotionWords } from "./promotion-words";

const atlas = { id: "a1", name: "Atlas Hydra FC", logoUrl: null };
const kouba = { id: "a2", name: "Kouba Stars", logoUrl: null };
const teams = { id: "m1", homeTeam: atlas, awayTeam: kouba, homeScore: 3, awayScore: 1 };

const toGold: PlayerPromotion = {
  kind: "PROMOTION",
  divisionFrom: 3,
  divisionTo: 4,
  eloFrom: 992,
  eloTo: 1007,
  match: teams,
};
const firstGold: PlayerPromotion = { ...toGold, kind: "FIRST_DIVISION", divisionFrom: null, eloFrom: null };

describe("promotionWords", () => {
  it("says a Promotion, its match, the Elo's change and the way to the next Division", () => {
    expect(promotionWords(toGold)).toEqual({
      eyebrow: "Verified result",
      match: "Atlas Hydra FC 3–1 Kouba Stars",
      title: "Promoted to Gold",
      elo: { from: 992, to: 1007, change: "+15" },
      next: "93 Elo to Platinum",
      spoken: "Promoted to Gold, up from Silver. Elo 1007, up 15. 93 Elo to Platinum. Atlas Hydra FC 3, Kouba Stars 1.",
    });
  });

  it("says a first Division without a change, which would give away the hidden Elo", () => {
    const words = promotionWords(firstGold);
    expect(words.eyebrow).toBe("Placement done");
    expect(words.title).toBe("You start in Gold");
    expect(words.elo).toEqual({ from: null, to: 1007, change: null });
    expect(words.spoken).toBe(
      "Placement done. You start in Gold. Elo 1007. 93 Elo to Platinum. Atlas Hydra FC 3, Kouba Stars 1.",
    );
  });

  it("says Diamond is the top Division", () => {
    const words = promotionWords({ ...toGold, divisionFrom: 5, divisionTo: 6, eloFrom: 1195, eloTo: 1210 });
    expect(words.next).toBe("The top Division");
    expect(words.spoken).toContain("Promoted to Diamond, up from Platinum. Elo 1210, up 15. The top Division.");
  });

  it("names the Division it came from for two Divisions up", () => {
    const words = promotionWords({ ...toGold, divisionTo: 5, eloTo: 1110 });
    expect(words.spoken).toContain("Promoted to Platinum, up from Silver. Elo 1110, up 118.");
  });

  it("neither counts nor gives a change for an Elo inside the cushion", () => {
    const words = promotionWords({ ...toGold, eloFrom: 950, eloTo: 980 });
    expect(words.elo).toEqual({ from: null, to: 980, change: null });
    expect(words.spoken).toContain("Elo 980. 120 Elo to Platinum.");
  });

  it("counts on the line itself", () => {
    expect(promotionWords({ ...toGold, eloTo: 1000 }).elo).toEqual({ from: 992, to: 1000, change: "+8" });
  });
});

type Rating = NonNullable<MatchDetail["viewerPlayerRating"]>;
const rated = (rating: Partial<Rating> | null, status: MatchDetail["status"] = "VERIFIED") =>
  ({
    id: "m1",
    status,
    homeTeam: { ...atlas, elo: 1011 },
    awayTeam: { ...kouba, elo: 1004 },
    viewerPlayerRating: rating && { matchNumber: 9, change: 15, after: 1007, divisionBefore: 3, divisionAfter: 4, ...rating },
  }) as unknown as MatchDetail;
const score = { homeScore: 3, awayScore: 1 };

describe("matchDivisionLine", () => {
  it("replays a Promotion with that match's own numbers", () => {
    expect(matchDivisionLine(rated({}), score)).toEqual({ words: "Promoted to Gold", division: 4, replay: toGold });
  });

  it("replays a first Division, with no Elo before it", () => {
    expect(matchDivisionLine(rated({ matchNumber: 4, change: null, divisionBefore: null }), score)).toEqual({
      words: "You start in Gold",
      division: 4,
      replay: firstGold,
    });
  });

  it("says a drop, with nothing to replay", () => {
    const drop = rated({ change: -12, after: 970, divisionBefore: 4, divisionAfter: 3 });
    expect(matchDivisionLine(drop, score)).toEqual({ words: "Down to Silver", division: 3, replay: null });
  });

  it("says nothing when the Division stayed the same", () => {
    expect(matchDivisionLine(rated({ divisionBefore: 4 }), score)).toBeNull();
  });

  it("says nothing for a match from before launch, even with a Division after and none before", () => {
    expect(matchDivisionLine(rated({ divisionBefore: null }), score)).toBeNull();
    expect(matchDivisionLine(rated({ divisionBefore: null, divisionAfter: null }), score)).toBeNull();
  });

  it("says nothing during Placement, or when the viewer wasn't rated", () => {
    const placement = { matchNumber: 2, change: null, after: null, divisionBefore: null, divisionAfter: null };
    expect(matchDivisionLine(rated(placement), score)).toBeNull();
    expect(matchDivisionLine(rated(null), score)).toBeNull();
  });

  it("says nothing with an API older than Promotions", () => {
    const old = rated({ matchNumber: 4, change: null });
    delete old.viewerPlayerRating!.divisionBefore;
    delete old.viewerPlayerRating!.divisionAfter;
    expect(matchDivisionLine(old, score)).toBeNull();
  });

  it("waits for the match to be verified and its score to be known", () => {
    expect(matchDivisionLine(rated({}, "DISPUTED"), score)).toBeNull();
    expect(matchDivisionLine(rated({}), null)).toBeNull();
  });
});
