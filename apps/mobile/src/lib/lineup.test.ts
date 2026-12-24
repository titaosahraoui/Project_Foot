import type { PlayerRatingSummary } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import {
  bench,
  choosePlayer,
  FORMATIONS,
  positionFor,
  positionToFill,
  cardLabel,
  lineupChanged,
  lineupProgress,
  matchesPlayed,
  matchesPlayedLabel,
  openingFormat,
  pickNote,
  pitchLayout,
  readOnlyCaption,
  shirtName,
} from "./lineup";

describe("lineupProgress", () => {
  const roster = 8;

  it("counts the positions still to choose", () => {
    const draft = new Map([
      ["GK", "a"],
      ["LB", "b"],
      ["RB", "c"],
      ["CM", "d"],
    ]);
    expect(lineupProgress("FIVE_A_SIDE", draft, roster)).toEqual({ ready: false, missing: "4 of 5 positions chosen" });
  });

  it("counts nothing chosen yet", () => {
    expect(lineupProgress("SEVEN_A_SIDE", new Map(), roster).missing).toBe("0 of 7 positions chosen");
  });

  it("asks for a goalkeeper when the goalkeeper is the only position left", () => {
    const draft = new Map([
      ["LB", "b"],
      ["RB", "c"],
      ["CM", "d"],
      ["ST", "e"],
    ]);
    expect(lineupProgress("FIVE_A_SIDE", draft, roster)).toEqual({ ready: false, missing: "Choose a goalkeeper" });
  });

  it("says when the Team has too few Players for the Format", () => {
    expect(lineupProgress("SEVEN_A_SIDE", new Map(), 5)).toEqual({
      ready: false,
      missing: "7v7 needs 7 Players. The Team has 5",
    });
  });

  it("is ready when every position has a Player", () => {
    const draft = new Map([
      ["GK", "a"],
      ["LB", "b"],
      ["RB", "c"],
      ["CM", "d"],
      ["ST", "e"],
    ]);
    expect(lineupProgress("FIVE_A_SIDE", draft, roster)).toEqual({ ready: true, missing: null });
  });
});

describe("openingFormat", () => {
  const saved = (format: "FIVE_A_SIDE" | "SEVEN_A_SIDE" | "ELEVEN_A_SIDE", updatedAt: string) => ({ format, updatedAt });

  it("opens on the next match's Format", () => {
    expect(
      openingFormat({ nextMatch: { format: "SEVEN_A_SIDE" }, lineups: [saved("ELEVEN_A_SIDE", "2026-12-01T10:00:00Z")] }),
    ).toBe("SEVEN_A_SIDE");
  });

  it("otherwise opens on the most recently saved Lineup's Format", () => {
    expect(
      openingFormat({
        nextMatch: undefined,
        lineups: [saved("FIVE_A_SIDE", "2026-11-02T10:00:00Z"), saved("ELEVEN_A_SIDE", "2026-12-01T10:00:00Z")],
      }),
    ).toBe("ELEVEN_A_SIDE");
  });

  it("otherwise opens on 5v5", () => {
    expect(openingFormat({ nextMatch: undefined, lineups: [] })).toBe("FIVE_A_SIDE");
  });
});

describe("pitchLayout", () => {
  // The pitch's width on a small phone and on an iPhone 15 Pro, inside the page's padding.
  const widths = [288, 361];
  const MIN_GAP = 4;

  it.each([
    ["FIVE_A_SIDE", 5, ["GK", "LB", "RB", "CM", "ST"], 0.62],
    ["SEVEN_A_SIDE", 7, ["GK", "LCB", "RCB", "LM", "CM", "RM", "ST"], 0.62],
    ["ELEVEN_A_SIDE", 11, ["GK", "LB", "LCB", "RCB", "RB", "LM", "LCM", "RCM", "RM", "LST", "RST"], 0.74],
  ] as const)("puts a card on every %s position on a pitch taller than it is wide", (format, count, codes, aspect) => {
    const layout = pitchLayout(format, 361);
    expect(layout.cards.map((c) => c.code)).toEqual(codes);
    expect(layout.cards).toHaveLength(count);
    expect(layout.width / layout.height).toBeCloseTo(aspect, 2);
    expect(layout.cardHeight).toBeGreaterThan(layout.cardWidth);
  });

  it.each(["FIVE_A_SIDE", "SEVEN_A_SIDE", "ELEVEN_A_SIDE"] as const)("keeps every %s card on the pitch, none touching", (format) => {
    for (const width of widths) {
      const layout = pitchLayout(format, width);
      const rects = layout.cards.map((c) => ({
        code: c.code,
        left: c.left,
        top: c.top,
        right: c.left + layout.cardWidth,
        bottom: c.top + layout.cardHeight,
      }));
      for (const r of rects) {
        expect(r.left).toBeGreaterThanOrEqual(0);
        expect(r.top).toBeGreaterThanOrEqual(0);
        expect(r.right).toBeLessThanOrEqual(layout.width);
        expect(r.bottom).toBeLessThanOrEqual(layout.height);
      }
      for (const a of rects) {
        for (const b of rects) {
          if (a === b) continue;
          const apart =
            a.right + MIN_GAP <= b.left || b.right + MIN_GAP <= a.left || a.bottom + MIN_GAP <= b.top || b.bottom + MIN_GAP <= a.top;
          expect(apart, `${format} at ${width}: ${a.code} touches ${b.code}`).toBe(true);
        }
      }
    }
  });

  it("puts the goalkeeper nearest our goal and the attack nearest theirs", () => {
    const layout = pitchLayout("FIVE_A_SIDE", 300);
    const top = (code: string) => layout.cards.find((c) => c.code === code)!.top;
    expect(top("GK")).toBeGreaterThan(top("LB"));
    expect(top("LB")).toBeGreaterThan(top("CM"));
    expect(top("CM")).toBeGreaterThan(top("ST"));
  });
});

describe("player card words", () => {
  it("prints the surname as on a shirt", () => {
    expect(shirtName("Yacine Belkacem")).toBe("BELKACEM");
    expect(shirtName("  Riad  Ben Mansouri ")).toBe("MANSOURI");
    expect(shirtName("Zizou")).toBe("ZIZOU");
  });

  it("shows matches played as N MP", () => {
    expect(matchesPlayed(8)).toBe("8 MP");
    expect(matchesPlayed(0)).toBe("0 MP");
    expect(matchesPlayedLabel(8)).toBe("8 matches played");
    expect(matchesPlayedLabel(1)).toBe("1 match played");
  });

  it("names the card for a screen reader as one item", () => {
    expect(
      cardLabel({ positionLabel: "Left back", player: { displayName: "Riad Mansouri", verifiedAppearances: 8 }, isCaptain: false }),
    ).toBe("Left back, Riad Mansouri, 8 matches played");
    expect(
      cardLabel({ positionLabel: "Goalkeeper", player: { displayName: "Yacine Belkacem", verifiedAppearances: 1 }, isCaptain: true }),
    ).toBe("Goalkeeper, Yacine Belkacem, Captain, 1 match played");
    expect(cardLabel({ positionLabel: "Striker", player: undefined, isCaptain: false })).toBe("Striker, no Player chosen");
  });

  it("names a card with the Player's Elo and Division, or their Placement", () => {
    const userId = "11111111-1111-4111-8111-111111111111";
    const card = (playerRating: PlayerRatingSummary) =>
      cardLabel({
        positionLabel: "Left back",
        player: { displayName: "Riad Mansouri", verifiedAppearances: 8, playerRating },
        isCaptain: false,
      });
    expect(card({ userId, elo: 1040, division: 4, ratedMatches: 8 })).toBe(
      "Left back, Riad Mansouri, Elo 1040, Platinum, 8 matches played",
    );
    expect(card({ userId, elo: null, division: null, ratedMatches: 2 })).toBe(
      "Left back, Riad Mansouri, Placement, 2 of 4 matches, 8 matches played",
    );
  });

  it("says where a Player is now in the pick sheet", () => {
    expect(pickNote("LB", "CM")).toBe("Now at LB. Choosing moves them here");
    expect(pickNote("CM", "CM")).toBe("Chosen for this position");
    expect(pickNote(undefined, "CM")).toBe("On the bench");
  });

  it("captions the Lineup a Player sees read-only", () => {
    expect(readOnlyCaption("FIVE_A_SIDE", true)).toBe("The Captain's 1-2-1 Lineup");
    expect(readOnlyCaption("ELEVEN_A_SIDE", false)).toBe("The Captain hasn't set a Lineup for this Format yet.");
  });
});

describe("bench", () => {
  it("lists the Players not in the Lineup, in roster order", () => {
    const members = [{ userId: "a" }, { userId: "b" }, { userId: "c" }, { userId: "d" }];
    const draft = new Map([
      ["GK", "a"],
      ["CM", "c"],
    ]);
    expect(bench(members, draft).map((m) => m.userId)).toEqual(["b", "d"]);
    expect(bench(members, new Map(members.map((m, i) => [String(i), m.userId])))).toEqual([]);
  });
});

describe("lineupChanged", () => {
  it("compares the draft with the saved Lineup, position by position", () => {
    const saved = [
      { positionCode: "GK", userId: "a" },
      { positionCode: "ST", userId: "b" },
    ];
    expect(lineupChanged(new Map([["GK", "a"], ["ST", "b"]]), saved)).toBe(false);
    expect(lineupChanged(new Map([["GK", "b"], ["ST", "a"]]), saved)).toBe(true);
    expect(lineupChanged(new Map([["GK", "a"]]), saved)).toBe(true);
    expect(lineupChanged(new Map(), [])).toBe(false);
  });
});

describe("choosePlayer", () => {
  const draft = new Map([
    ["GK", "a"],
    ["CM", "b"],
  ]);

  it("puts the Player at the position and takes them out of any other", () => {
    expect([...choosePlayer(draft, "ST", "b")]).toEqual([
      ["GK", "a"],
      ["ST", "b"],
    ]);
  });

  it("replaces whoever held the position, who goes to the bench", () => {
    expect(choosePlayer(draft, "CM", "c").get("CM")).toBe("c");
    expect([...choosePlayer(draft, "CM", "c").values()]).not.toContain("b");
  });

  it("clears the position", () => {
    expect([...choosePlayer(draft, "GK", null)]).toEqual([["CM", "b"]]);
  });

  it("leaves the Lineup it was given alone", () => {
    choosePlayer(draft, "ST", "b");
    expect(draft.get("CM")).toBe("b");
  });
});

describe("positionToFill", () => {
  it("is the goalkeeper first, then the first empty position in the formation", () => {
    expect(positionToFill("FIVE_A_SIDE", new Map([["LB", "x"]]))).toBe("GK");
    expect(positionToFill("FIVE_A_SIDE", new Map([["GK", "x"], ["LB", "y"]]))).toBe("RB");
    const full = new Map(FORMATIONS.FIVE_A_SIDE.positions.map((p, i) => [p.code, String(i)]));
    expect(positionToFill("FIVE_A_SIDE", full)).toBeUndefined();
  });
});

describe("positionFor", () => {
  it("finds a position in the Format's formation", () => {
    expect(positionFor("SEVEN_A_SIDE", "RM")?.label).toBe("Right midfield");
    expect(positionFor("FIVE_A_SIDE", "RM")).toBeUndefined();
  });
});
