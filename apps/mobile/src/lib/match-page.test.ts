import type { MatchDetail, MatchResultViewerState } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import {
  matchPlaceWords,
  matchStatusWords,
  matchTermsWords,
  matchTimeline,
  presentMatchPage,
  viewerSideOf,
} from "./match-page";

const casbahCaptainId = "00000000-0000-4000-8000-0000000000c2";
const atlasCaptainId = "00000000-0000-4000-8000-0000000000c1";
const matchId = "00000000-0000-4000-8000-000000000001";

type MatchOverrides = Partial<Omit<MatchDetail, "viewerActions">> & {
  viewerActions?: Partial<MatchDetail["viewerActions"]>;
};

/** The 18:00–19:00 UTC match on 12 December: Atlas Hydra FC (home, the viewer's side) v Casbah United. */
function match({ viewerActions, ...overrides }: MatchOverrides = {}): MatchDetail {
  return {
    id: matchId,
    bookingId: "00000000-0000-4000-8000-000000000002",
    homeTeamId: "00000000-0000-4000-8000-0000000000a1",
    awayTeamId: "00000000-0000-4000-8000-0000000000a2",
    homeCaptainId: atlasCaptainId,
    awayCaptainId: casbahCaptainId,
    pitchOwnerId: "00000000-0000-4000-8000-0000000000f1",
    startAt: "2026-12-12T18:00:00.000Z",
    endAt: "2026-12-12T19:00:00.000Z",
    format: "FIVE_A_SIDE",
    status: "SCHEDULED",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    homeTeam: {
      id: "00000000-0000-4000-8000-0000000000a1",
      name: "Atlas Hydra FC",
      logoUrl: null,
      elo: 1011,
    },
    awayTeam: {
      id: "00000000-0000-4000-8000-0000000000a2",
      name: "Casbah United",
      logoUrl: null,
      elo: 1004,
    },
    pitch: {
      id: "00000000-0000-4000-8000-0000000000b1",
      name: "Hydra Arena",
      address: "12 Rue Djamel Cherif, Hydra",
      city: "Algiers",
      surface: "ARTIFICIAL_TURF",
      latitude: 36.74,
      longitude: 3.03,
    },
    homeCaptain: { id: atlasCaptainId, displayName: "Yacine Belkacem" },
    awayCaptain: { id: casbahCaptainId, displayName: "Mehdi Boudiaf" },
    algiersDateLabel: "Sat, Dec 12, 2026",
    algiersTimeRangeLabel: "19:00 - 20:00",
    algiersKickoffLabel: "19:00",
    priceAmountMinor: 400000,
    currency: "DZD",
    paymentStatus: "UNPAID",
    pitchOwner: { id: "00000000-0000-4000-8000-0000000000f1", displayName: "Owner" },
    participants: [],
    ...overrides,
    viewerActions: {
      canSubmitLineup: false,
      canCancel: false,
      canSubmitResult: false,
      resultDeadline: "2026-12-14T19:00:00Z",
      canDispute: true,
      role: "HOME_CAPTAIN",
      allowedActions: [],
      ...viewerActions,
    },
  } as MatchDetail;
}

/** A result state with nothing submitted. */
function result(overrides: Partial<MatchResultViewerState> = {}): MatchResultViewerState {
  return {
    matchId,
    viewerRole: "HOME_CAPTAIN",
    hasViewerSubmitted: false,
    submittedRoleCount: 0,
    submittedRoles: [],
    status: "AWAITING_RESULTS",
    mySubmission: null,
    result: null,
    dispute: null,
    consensusWindow: null,
    ...overrides,
  } as MatchResultViewerState;
}

const at = (iso: string) => new Date(iso);

describe("presentMatchPage", () => {
  it("offers Set lineup before kick-off", () => {
    expect(
      presentMatchPage({
        match: match({ viewerActions: { canSubmitLineup: true } }),
        result: null,
        viewerSide: "home",
        now: at("2026-12-11T20:00:00Z"),
      }),
    ).toMatchObject({
      state: "upcoming",
      line: "Kick-off Tomorrow, 19:00",
      primary: { label: "Set lineup", action: "lineup" },
    });
  });

  it("says Playing now until the scheduled end, with no action", () => {
    expect(
      presentMatchPage({
        match: match(),
        result: null,
        viewerSide: "home",
        now: at("2026-12-12T18:30:00Z"),
      }),
    ).toEqual({
      state: "playing",
      status: { kind: "confirmed", label: "Playing now" },
      line: "Playing now, until 20:00",
    });
  });

  it("offers the score after the scheduled end", () => {
    expect(
      presentMatchPage({
        match: match({ viewerActions: { canSubmitResult: true } }),
        result: result(),
        viewerSide: "home",
        now: at("2026-12-12T19:05:00Z"),
      }),
    ).toMatchObject({
      state: "score-due",
      line: "Submit the score by Mon 14 Dec, 20:00",
      primary: { label: "Submit the score", action: "score" },
    });
  });

  it("stops offering the score once the deadline passes", () => {
    const view = presentMatchPage({
      match: match({ viewerActions: { canSubmitResult: true } }),
      result: result(),
      viewerSide: "home",
      now: at("2026-12-14T19:00:00Z"),
    });
    expect(view.primary).toBeUndefined();
    expect(view.line).toBe("Deadline passed · Today, 20:00");
  });

  it("keeps the others' scores hidden after the viewer submits", () => {
    expect(
      presentMatchPage({
        match: match({ status: "AWAITING_RESULTS" }),
        result: result({
          hasViewerSubmitted: true,
          submittedRoleCount: 1,
          mySubmission: { homeScore: 2, awayScore: 1 } as MatchResultViewerState["mySubmission"],
        }),
        viewerSide: "home",
        now: at("2026-12-12T20:00:00Z"),
      }).line,
    ).toBe("You submitted 2–1. Waiting for 2 more scores.");
  });

  it("offers Dispute to the Team that dissented", () => {
    expect(
      presentMatchPage({
        match: match({ status: "CONSENSUS_PENDING" }),
        result: result({
          consensusWindow: {
            status: "OPEN",
            proposedHomeScore: 2,
            proposedAwayScore: 1,
            dissentingRole: "HOME_CAPTAIN",
            closesAt: "2026-12-13T18:00:00Z",
          } as MatchResultViewerState["consensusWindow"],
        }),
        viewerSide: "home",
        now: at("2026-12-12T20:00:00Z"),
      }),
    ).toMatchObject({
      state: "majority",
      line: "The others agreed on 2–1. You can dispute until Tomorrow, 19:00.",
      primary: { label: "Dispute", action: "dispute" },
    });
  });

  it("tells the Team that agreed how long the other side can dispute", () => {
    expect(
      presentMatchPage({
        match: match({ status: "CONSENSUS_PENDING" }),
        result: result({
          hasViewerSubmitted: true,
          submittedRoleCount: 3,
          mySubmission: { homeScore: 2, awayScore: 1 } as MatchResultViewerState["mySubmission"],
          consensusWindow: {
            status: "OPEN",
            proposedHomeScore: 2,
            proposedAwayScore: 1,
            dissentingRole: "AWAY_CAPTAIN",
            closesAt: "2026-12-13T18:00:00Z",
          } as MatchResultViewerState["consensusWindow"],
        }),
        viewerSide: "home",
        now: at("2026-12-12T20:00:00Z"),
      }),
    ).toMatchObject({
      state: "waiting",
      line: "Agreed on 2–1. Casbah United can dispute until Tomorrow, 19:00.",
    });
  });

  it("gives the result from the viewer's side with the Elo change", () => {
    expect(
      presentMatchPage({
        match: match({ status: "VERIFIED" }),
        result: result({
          result: { homeScore: 2, awayScore: 1 } as MatchResultViewerState["result"],
        }),
        viewerSide: "home",
        ratingEntry: { ratingChange: 12, ratingAfter: 1023 },
        now: at("2026-12-13T10:00:00Z"),
      }).line,
    ).toBe("Win · 2–1 · +12 Elo, now 1023");
  });

  it("says an Admin is reviewing a disputed result", () => {
    expect(
      presentMatchPage({
        match: match({ status: "DISPUTED" }),
        result: result(),
        viewerSide: "home",
        now: at("2026-12-13T10:00:00Z"),
      }).line,
    ).toBe("An Admin is reviewing this result.");
  });

  it("says who cancelled and when", () => {
    const cancelled = match({ status: "CANCELLED" });
    const now = at("2026-12-12T10:00:00Z");
    expect(
      presentMatchPage({
        match: cancelled,
        result: null,
        viewerSide: "home",
        now,
        booking: { cancelledAt: "2026-12-12T09:00:00Z", cancelledByUserId: casbahCaptainId },
      }),
    ).toMatchObject({
      state: "cancelled",
      line: "Cancelled by Casbah United · Today, 10:00",
      primary: { label: "Open the challenge", action: "challenge" },
    });
    expect(
      presentMatchPage({
        match: cancelled,
        result: null,
        viewerSide: "home",
        now,
        booking: {
          cancelledAt: "2026-12-12T09:00:00Z",
          cancelledByUserId: "owner-1",
          cancellationReason: "Floodlights are broken",
        },
      }).line,
    ).toBe("Cancelled by the Pitch Owner · Today, 10:00 · Floodlights are broken");
    expect(presentMatchPage({ match: cancelled, result: null, viewerSide: "home", now }).line).toBe(
      "Cancelled",
    );
  });

  it("records a no-show", () => {
    expect(
      presentMatchPage({
        match: match({ status: "NO_SHOW" }),
        result: null,
        viewerSide: "home",
        now: at("2026-12-13T10:00:00Z"),
      }),
    ).toEqual({
      state: "no-show",
      status: { kind: "closed", label: "No-show" },
      line: "Recorded as a no-show.",
    });
  });
});

it("names each match status in words", () => {
  expect(matchStatusWords("SCHEDULED")).toEqual({ kind: "confirmed", label: "Confirmed" });
  expect(matchStatusWords("AWAITING_RESULTS")).toEqual({
    kind: "waiting",
    label: "Waiting for scores",
  });
  expect(matchStatusWords("CONSENSUS_PENDING")).toEqual({
    kind: "waiting",
    label: "Waiting for scores",
  });
  expect(matchStatusWords("VERIFIED")).toEqual({ kind: "verified", label: "Verified" });
  expect(matchStatusWords("DISPUTED")).toEqual({ kind: "disputed", label: "Disputed" });
  expect(matchStatusWords("CANCELLED")).toEqual({ kind: "closed", label: "Cancelled" });
  expect(matchStatusWords("NO_SHOW")).toEqual({ kind: "closed", label: "No-show" });
});

it("gives the Game Option and its price, with how it is paid", () => {
  expect(matchTermsWords(match())).toBe("5v5 · 60 min · 4,000 DZD, pay at the Pitch");
  expect(matchTermsWords(match({ paymentStatus: "PAID_AT_VENUE" }))).toBe(
    "5v5 · 60 min · 4,000 DZD, paid at the Pitch",
  );
});

describe("matchTimeline", () => {
  const booking = {
    createdAt: "2026-12-10T09:00:00Z",
    confirmedAt: "2026-12-10T12:00:00Z",
    cancelledAt: null,
  };

  it("marks what has happened, with its day", () => {
    expect(
      matchTimeline({
        match: match({ status: "AWAITING_RESULTS" }),
        booking,
        result: result({ submittedRoleCount: 2 }),
        now: at("2026-12-12T20:00:00Z"),
      }),
    ).toEqual([
      { label: "Booking requested", when: "Thu 10 Dec, 10:00", done: true },
      { label: "Pitch Owner confirmed", when: "Thu 10 Dec, 13:00", done: true },
      { label: "Kick-off", when: "Today, 19:00", done: true },
      { label: "Scores", when: "2 of 3 in", done: false },
      { label: "Verified", done: false },
    ]);
  });

  it("ends at the cancellation for a cancelled match", () => {
    expect(
      matchTimeline({
        match: match({ status: "CANCELLED" }),
        booking: { ...booking, cancelledAt: "2026-12-11T09:00:00Z" },
        result: null,
        now: at("2026-12-12T20:00:00Z"),
      }),
    ).toEqual([
      { label: "Booking requested", when: "Thu 10 Dec, 10:00", done: true },
      { label: "Pitch Owner confirmed", when: "Thu 10 Dec, 13:00", done: true },
      { label: "Cancelled", when: "Yesterday, 10:00", done: true },
    ]);
  });

  it("leaves out the Booking's steps until it loads", () => {
    expect(
      matchTimeline({
        match: match({ status: "VERIFIED" }),
        booking: null,
        result: result({
          submittedRoleCount: 3,
          result: {
            homeScore: 2,
            awayScore: 1,
            verifiedAt: "2026-12-13T09:00:00Z",
          } as MatchResultViewerState["result"],
        }),
        now: at("2026-12-13T10:00:00Z"),
      }),
    ).toEqual([
      { label: "Kick-off", when: "Yesterday, 19:00", done: true },
      { label: "Scores", when: "3 of 3 in", done: true },
      { label: "Verified", when: "Today, 10:00", done: true },
    ]);
  });
});

it("finds the viewer's side from their role in the match", () => {
  expect(viewerSideOf("HOME_CAPTAIN")).toBe("home");
  expect(viewerSideOf("AWAY_PLAYER")).toBe("away");
  expect(viewerSideOf("PITCH_OWNER")).toBeNull();
  expect(viewerSideOf("ADMIN")).toBeNull();
});

it("names the Pitch with its address", () => {
  expect(matchPlaceWords(match().pitch)).toBe("Hydra Arena · 12 Rue Djamel Cherif, Hydra");
  expect(matchPlaceWords({ name: "Hydra Arena", address: null })).toBe("Hydra Arena");
});
