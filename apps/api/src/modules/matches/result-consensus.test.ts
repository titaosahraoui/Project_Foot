import { describe, expect, it } from "vitest";
import {
  evaluateConsensus,
  type ResultSubmissionInput,
} from "./result-consensus";

function getPermutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  const result: T[][] = [];
  for (let i = 0; i < items.length; i++) {
    const current = items[i]!;
    const remaining = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const perm of getPermutations(remaining)) {
      result.push([current, ...perm]);
    }
  }
  return result;
}

describe("result-consensus engine (M11-T02)", () => {
  describe("Rule 1: Three equal verifies unanimous", () => {
    const testCases = [
      { homeScore: 0, awayScore: 0 },
      { homeScore: 2, awayScore: 1 },
      { homeScore: 3, awayScore: 3 },
      { homeScore: 10, awayScore: 0 },
      { homeScore: 99, awayScore: 99 },
    ];

    testCases.forEach(({ homeScore, awayScore }) => {
      it(`verifies unanimous for score ${homeScore}-${awayScore} across all permutations (before and after deadline)`, () => {
        const baseSubmissions: ResultSubmissionInput[] = [
          { role: "HOME_CAPTAIN", homeScore, awayScore },
          { role: "AWAY_CAPTAIN", homeScore, awayScore },
          { role: "PITCH_OWNER", homeScore, awayScore },
        ];

        const permutations = getPermutations(baseSubmissions);
        expect(permutations).toHaveLength(6);

        for (const perm of permutations) {
          // Before deadline
          const resBefore = evaluateConsensus(perm, false);
          expect(resBefore).toEqual({
            type: "VERIFY_UNANIMOUS",
            score: { homeScore, awayScore },
          });

          // After deadline
          const resAfter = evaluateConsensus(perm, true);
          expect(resAfter).toEqual({
            type: "VERIFY_UNANIMOUS",
            score: { homeScore, awayScore },
          });
        }
      });
    });
  });

  describe("Rule 2: Three with two equal starts majority", () => {
    describe("HOME_CAPTAIN and AWAY_CAPTAIN agree, PITCH_OWNER dissents", () => {
      const cases = [
        {
          agreed: { homeScore: 3, awayScore: 1 },
          dissent: { homeScore: 2, awayScore: 1 }, // differing home score
        },
        {
          agreed: { homeScore: 0, awayScore: 2 },
          dissent: { homeScore: 0, awayScore: 0 }, // differing away score
        },
        {
          agreed: { homeScore: 5, awayScore: 4 },
          dissent: { homeScore: 4, awayScore: 5 }, // flipped scores
        },
      ];

      cases.forEach(({ agreed, dissent }, idx) => {
        it(`detects majority with PITCH_OWNER dissenting (case ${idx + 1}) across all 6 permutations`, () => {
          const baseSubmissions: ResultSubmissionInput[] = [
            { role: "HOME_CAPTAIN", ...agreed },
            { role: "AWAY_CAPTAIN", ...agreed },
            { role: "PITCH_OWNER", ...dissent },
          ];

          const permutations = getPermutations(baseSubmissions);
          for (const perm of permutations) {
            expect(evaluateConsensus(perm, false)).toEqual({
              type: "START_MAJORITY_PENDING",
              score: agreed,
              dissentingRole: "PITCH_OWNER",
            });
            expect(evaluateConsensus(perm, true)).toEqual({
              type: "START_MAJORITY_PENDING",
              score: agreed,
              dissentingRole: "PITCH_OWNER",
            });
          }
        });
      });
    });

    describe("HOME_CAPTAIN and PITCH_OWNER agree, AWAY_CAPTAIN dissents", () => {
      const cases = [
        {
          agreed: { homeScore: 2, awayScore: 0 },
          dissent: { homeScore: 1, awayScore: 0 },
        },
        {
          agreed: { homeScore: 1, awayScore: 3 },
          dissent: { homeScore: 1, awayScore: 2 },
        },
        {
          agreed: { homeScore: 0, awayScore: 0 },
          dissent: { homeScore: 1, awayScore: 1 },
        },
      ];

      cases.forEach(({ agreed, dissent }, idx) => {
        it(`detects majority with AWAY_CAPTAIN dissenting (case ${idx + 1}) across all 6 permutations`, () => {
          const baseSubmissions: ResultSubmissionInput[] = [
            { role: "HOME_CAPTAIN", ...agreed },
            { role: "PITCH_OWNER", ...agreed },
            { role: "AWAY_CAPTAIN", ...dissent },
          ];

          const permutations = getPermutations(baseSubmissions);
          for (const perm of permutations) {
            expect(evaluateConsensus(perm, false)).toEqual({
              type: "START_MAJORITY_PENDING",
              score: agreed,
              dissentingRole: "AWAY_CAPTAIN",
            });
            expect(evaluateConsensus(perm, true)).toEqual({
              type: "START_MAJORITY_PENDING",
              score: agreed,
              dissentingRole: "AWAY_CAPTAIN",
            });
          }
        });
      });
    });

    describe("AWAY_CAPTAIN and PITCH_OWNER agree, HOME_CAPTAIN dissents", () => {
      const cases = [
        {
          agreed: { homeScore: 1, awayScore: 4 },
          dissent: { homeScore: 2, awayScore: 4 },
        },
        {
          agreed: { homeScore: 6, awayScore: 2 },
          dissent: { homeScore: 6, awayScore: 1 },
        },
        {
          agreed: { homeScore: 99, awayScore: 0 },
          dissent: { homeScore: 98, awayScore: 0 },
        },
      ];

      cases.forEach(({ agreed, dissent }, idx) => {
        it(`detects majority with HOME_CAPTAIN dissenting (case ${idx + 1}) across all 6 permutations`, () => {
          const baseSubmissions: ResultSubmissionInput[] = [
            { role: "AWAY_CAPTAIN", ...agreed },
            { role: "PITCH_OWNER", ...agreed },
            { role: "HOME_CAPTAIN", ...dissent },
          ];

          const permutations = getPermutations(baseSubmissions);
          for (const perm of permutations) {
            expect(evaluateConsensus(perm, false)).toEqual({
              type: "START_MAJORITY_PENDING",
              score: agreed,
              dissentingRole: "HOME_CAPTAIN",
            });
            expect(evaluateConsensus(perm, true)).toEqual({
              type: "START_MAJORITY_PENDING",
              score: agreed,
              dissentingRole: "HOME_CAPTAIN",
            });
          }
        });
      });
    });
  });

  describe("Rule 3: Three different disputes with ALL_DIFFERENT", () => {
    const cases = [
      {
        home: { homeScore: 1, awayScore: 0 },
        away: { homeScore: 2, awayScore: 1 },
        owner: { homeScore: 0, awayScore: 0 },
      },
      {
        home: { homeScore: 3, awayScore: 2 },
        away: { homeScore: 3, awayScore: 1 },
        owner: { homeScore: 3, awayScore: 0 },
      },
      {
        home: { homeScore: 2, awayScore: 3 },
        away: { homeScore: 1, awayScore: 3 },
        owner: { homeScore: 0, awayScore: 3 },
      },
    ];

    cases.forEach(({ home, away, owner }, idx) => {
      it(`disputes as ALL_DIFFERENT (case ${idx + 1}) across all 6 permutations`, () => {
        const baseSubmissions: ResultSubmissionInput[] = [
          { role: "HOME_CAPTAIN", ...home },
          { role: "AWAY_CAPTAIN", ...away },
          { role: "PITCH_OWNER", ...owner },
        ];

        const permutations = getPermutations(baseSubmissions);
        for (const perm of permutations) {
          expect(evaluateConsensus(perm, false)).toEqual({
            type: "DISPUTED",
            reason: "ALL_DIFFERENT",
          });
          expect(evaluateConsensus(perm, true)).toEqual({
            type: "DISPUTED",
            reason: "ALL_DIFFERENT",
          });
        }
      });
    });
  });

  describe("Rule 4: Before deadline any missing role waits (AWAITING_SUBMISSIONS)", () => {
    it("returns AWAITING_SUBMISSIONS when 0 submissions provided", () => {
      expect(evaluateConsensus([], false)).toEqual({
        type: "AWAITING_SUBMISSIONS",
      });
    });

    it("returns AWAITING_SUBMISSIONS when only 1 submission provided (each role)", () => {
      expect(
        evaluateConsensus(
          [{ role: "HOME_CAPTAIN", homeScore: 3, awayScore: 1 }],
          false,
        ),
      ).toEqual({ type: "AWAITING_SUBMISSIONS" });

      expect(
        evaluateConsensus(
          [{ role: "AWAY_CAPTAIN", homeScore: 3, awayScore: 1 }],
          false,
        ),
      ).toEqual({ type: "AWAITING_SUBMISSIONS" });

      expect(
        evaluateConsensus(
          [{ role: "PITCH_OWNER", homeScore: 3, awayScore: 1 }],
          false,
        ),
      ).toEqual({ type: "AWAITING_SUBMISSIONS" });
    });

    it("returns AWAITING_SUBMISSIONS when 2 submissions provided (even if matching or differing)", () => {
      // Matching captains before deadline: must wait for pitch owner!
      const matchingCaptains: ResultSubmissionInput[] = [
        { role: "HOME_CAPTAIN", homeScore: 2, awayScore: 2 },
        { role: "AWAY_CAPTAIN", homeScore: 2, awayScore: 2 },
      ];
      for (const perm of getPermutations(matchingCaptains)) {
        expect(evaluateConsensus(perm, false)).toEqual({
          type: "AWAITING_SUBMISSIONS",
        });
      }

      // Differing captains before deadline
      const differingCaptains: ResultSubmissionInput[] = [
        { role: "HOME_CAPTAIN", homeScore: 2, awayScore: 1 },
        { role: "AWAY_CAPTAIN", homeScore: 1, awayScore: 1 },
      ];
      for (const perm of getPermutations(differingCaptains)) {
        expect(evaluateConsensus(perm, false)).toEqual({
          type: "AWAITING_SUBMISSIONS",
        });
      }

      // Matching home and owner before deadline
      const matchingHomeOwner: ResultSubmissionInput[] = [
        { role: "HOME_CAPTAIN", homeScore: 4, awayScore: 0 },
        { role: "PITCH_OWNER", homeScore: 4, awayScore: 0 },
      ];
      for (const perm of getPermutations(matchingHomeOwner)) {
        expect(evaluateConsensus(perm, false)).toEqual({
          type: "AWAITING_SUBMISSIONS",
        });
      }

      // Differing home and owner before deadline
      const differingHomeOwner: ResultSubmissionInput[] = [
        { role: "HOME_CAPTAIN", homeScore: 4, awayScore: 0 },
        { role: "PITCH_OWNER", homeScore: 3, awayScore: 0 },
      ];
      for (const perm of getPermutations(differingHomeOwner)) {
        expect(evaluateConsensus(perm, false)).toEqual({
          type: "AWAITING_SUBMISSIONS",
        });
      }

      // Matching away and owner before deadline
      const matchingAwayOwner: ResultSubmissionInput[] = [
        { role: "AWAY_CAPTAIN", homeScore: 1, awayScore: 5 },
        { role: "PITCH_OWNER", homeScore: 1, awayScore: 5 },
      ];
      for (const perm of getPermutations(matchingAwayOwner)) {
        expect(evaluateConsensus(perm, false)).toEqual({
          type: "AWAITING_SUBMISSIONS",
        });
      }

      // Differing away and owner before deadline
      const differingAwayOwner: ResultSubmissionInput[] = [
        { role: "AWAY_CAPTAIN", homeScore: 1, awayScore: 5 },
        { role: "PITCH_OWNER", homeScore: 2, awayScore: 5 },
      ];
      for (const perm of getPermutations(differingAwayOwner)) {
        expect(evaluateConsensus(perm, false)).toEqual({
          type: "AWAITING_SUBMISSIONS",
        });
      }
    });
  });

  describe("Rule 5: After deadline matching captains with missing owner verifies CAPTAINS_AGREED", () => {
    const scores = [
      { homeScore: 0, awayScore: 0 },
      { homeScore: 3, awayScore: 1 },
      { homeScore: 5, awayScore: 6 },
      { homeScore: 99, awayScore: 0 },
    ];

    scores.forEach(({ homeScore, awayScore }) => {
      it(`verifies CAPTAINS_AGREED for score ${homeScore}-${awayScore} in all permutations`, () => {
        const baseSubmissions: ResultSubmissionInput[] = [
          { role: "HOME_CAPTAIN", homeScore, awayScore },
          { role: "AWAY_CAPTAIN", homeScore, awayScore },
        ];

        const permutations = getPermutations(baseSubmissions);
        for (const perm of permutations) {
          expect(evaluateConsensus(perm, true)).toEqual({
            type: "VERIFY_CAPTAINS_AGREED",
            score: { homeScore, awayScore },
          });
        }
      });
    });
  });

  describe("Rule 6: After deadline two matching with one missing captain starts majority", () => {
    it("HOME_CAPTAIN and PITCH_OWNER match, AWAY_CAPTAIN missing -> START_MAJORITY_PENDING (dissentingRole: null)", () => {
      const baseSubmissions: ResultSubmissionInput[] = [
        { role: "HOME_CAPTAIN", homeScore: 4, awayScore: 2 },
        { role: "PITCH_OWNER", homeScore: 4, awayScore: 2 },
      ];

      for (const perm of getPermutations(baseSubmissions)) {
        expect(evaluateConsensus(perm, true)).toEqual({
          type: "START_MAJORITY_PENDING",
          score: { homeScore: 4, awayScore: 2 },
          dissentingRole: null,
        });
      }
    });

    it("AWAY_CAPTAIN and PITCH_OWNER match, HOME_CAPTAIN missing -> START_MAJORITY_PENDING (dissentingRole: null)", () => {
      const baseSubmissions: ResultSubmissionInput[] = [
        { role: "AWAY_CAPTAIN", homeScore: 1, awayScore: 3 },
        { role: "PITCH_OWNER", homeScore: 1, awayScore: 3 },
      ];

      for (const perm of getPermutations(baseSubmissions)) {
        expect(evaluateConsensus(perm, true)).toEqual({
          type: "START_MAJORITY_PENDING",
          score: { homeScore: 1, awayScore: 3 },
          dissentingRole: null,
        });
      }
    });
  });

  describe("Rule 7: Fewer than two matching after deadline disputes with NO_AGREEMENT", () => {
    it("disputes when captains submitted differing scores after deadline (missing owner)", () => {
      const baseSubmissions: ResultSubmissionInput[] = [
        { role: "HOME_CAPTAIN", homeScore: 2, awayScore: 1 },
        { role: "AWAY_CAPTAIN", homeScore: 1, awayScore: 1 },
      ];

      for (const perm of getPermutations(baseSubmissions)) {
        expect(evaluateConsensus(perm, true)).toEqual({
          type: "DISPUTED",
          reason: "NO_AGREEMENT",
        });
      }
    });

    it("disputes when HOME_CAPTAIN and PITCH_OWNER differ after deadline (missing away captain)", () => {
      const baseSubmissions: ResultSubmissionInput[] = [
        { role: "HOME_CAPTAIN", homeScore: 3, awayScore: 0 },
        { role: "PITCH_OWNER", homeScore: 2, awayScore: 0 },
      ];

      for (const perm of getPermutations(baseSubmissions)) {
        expect(evaluateConsensus(perm, true)).toEqual({
          type: "DISPUTED",
          reason: "NO_AGREEMENT",
        });
      }
    });

    it("disputes when AWAY_CAPTAIN and PITCH_OWNER differ after deadline (missing home captain)", () => {
      const baseSubmissions: ResultSubmissionInput[] = [
        { role: "AWAY_CAPTAIN", homeScore: 0, awayScore: 1 },
        { role: "PITCH_OWNER", homeScore: 1, awayScore: 1 },
      ];

      for (const perm of getPermutations(baseSubmissions)) {
        expect(evaluateConsensus(perm, true)).toEqual({
          type: "DISPUTED",
          reason: "NO_AGREEMENT",
        });
      }
    });

    it("disputes when only 1 submission exists after deadline", () => {
      expect(
        evaluateConsensus(
          [{ role: "HOME_CAPTAIN", homeScore: 5, awayScore: 2 }],
          true,
        ),
      ).toEqual({
        type: "DISPUTED",
        reason: "NO_AGREEMENT",
      });

      expect(
        evaluateConsensus(
          [{ role: "AWAY_CAPTAIN", homeScore: 5, awayScore: 2 }],
          true,
        ),
      ).toEqual({
        type: "DISPUTED",
        reason: "NO_AGREEMENT",
      });

      expect(
        evaluateConsensus(
          [{ role: "PITCH_OWNER", homeScore: 5, awayScore: 2 }],
          true,
        ),
      ).toEqual({
        type: "DISPUTED",
        reason: "NO_AGREEMENT",
      });
    });

    it("disputes when 0 submissions exist after deadline", () => {
      expect(evaluateConsensus([], true)).toEqual({
        type: "DISPUTED",
        reason: "NO_AGREEMENT",
      });
    });
  });

  describe("Array order independence and deduplication", () => {
    it("handles full Prisma-like submission objects with id, matchId, submittedAt", () => {
      const submissions = [
        {
          id: "sub-1",
          matchId: "match-1",
          role: "HOME_CAPTAIN" as const,
          homeScore: 3,
          awayScore: 2,
          submittedAt: new Date("2026-10-15T20:00:00Z"),
        },
        {
          id: "sub-2",
          matchId: "match-1",
          role: "AWAY_CAPTAIN" as const,
          homeScore: 3,
          awayScore: 2,
          submittedAt: new Date("2026-10-15T20:05:00Z"),
        },
        {
          id: "sub-3",
          matchId: "match-1",
          role: "PITCH_OWNER" as const,
          homeScore: 3,
          awayScore: 2,
          submittedAt: new Date("2026-10-15T20:10:00Z"),
        },
      ];

      expect(evaluateConsensus(submissions, false)).toEqual({
        type: "VERIFY_UNANIMOUS",
        score: { homeScore: 3, awayScore: 2 },
      });
    });

    it("deduplicates multiple submissions by role taking latest entry without crashing", () => {
      const submissions: ResultSubmissionInput[] = [
        { role: "HOME_CAPTAIN", homeScore: 1, awayScore: 0 },
        { role: "HOME_CAPTAIN", homeScore: 2, awayScore: 0 }, // updated
        { role: "AWAY_CAPTAIN", homeScore: 2, awayScore: 0 },
        { role: "PITCH_OWNER", homeScore: 2, awayScore: 0 },
      ];

      expect(evaluateConsensus(submissions, false)).toEqual({
        type: "VERIFY_UNANIMOUS",
        score: { homeScore: 2, awayScore: 0 },
      });
    });
  });
});
