import { expect, it } from "vitest";
import { pastMatchWords } from "./match-results";

it("words a past match from the viewer's side", () => {
  expect(
    pastMatchWords(
      {
        actualScore: 0,
        ratingChange: -9,
        ratingAfter: 1002,
        match: { homeScore: 3, awayScore: 1 },
      },
      "away",
    ),
  ).toEqual({ score: "1–3", result: "L", resultLabel: "Loss", elo: "−9 Elo to 1002" });
  expect(pastMatchWords({ actualScore: "1", ratingChange: 12, ratingAfter: 1023 }, "home")).toEqual(
    {
      result: "W",
      resultLabel: "Win",
      elo: "+12 Elo to 1023",
    },
  );
});

it("words a draw with no Elo change", () => {
  expect(
    pastMatchWords(
      {
        actualScore: "0.5",
        ratingChange: 0,
        ratingAfter: 1000,
        match: { homeScore: 2, awayScore: 2 },
      },
      "home",
    ),
  ).toEqual({ score: "2–2", result: "D", resultLabel: "Draw", elo: "±0 Elo to 1000" });
});
