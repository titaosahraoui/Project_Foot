import { describe, expect, it } from "vitest";
import { challengeDock, orderChallenges, versus } from "./challenge-board";

const NOW = new Date("2026-12-20T12:00:00.000Z");

function c(id: string, over: { status: string; startAt: string; responseDeadline?: string }) {
  return { id, responseDeadline: "2026-12-21T12:00:00.000Z", ...over };
}

describe("orderChallenges", () => {
  it("puts challenges waiting for an answer first, then upcoming accepted ones by kick-off, then earlier ones newest first", () => {
    const items = [
      c("declined-old", { status: "DECLINED", startAt: "2026-12-10T18:00:00.000Z" }),
      c("accepted-later", { status: "ACCEPTED", startAt: "2026-12-28T18:00:00.000Z" }),
      c("pending", { status: "PENDING", startAt: "2026-12-26T18:00:00.000Z" }),
      c("accepted-played", { status: "ACCEPTED", startAt: "2026-12-18T18:00:00.000Z" }),
      c("accepted-soon", { status: "ACCEPTED", startAt: "2026-12-24T18:00:00.000Z" }),
      c("cancelled-newer", { status: "CANCELLED", startAt: "2026-12-19T18:00:00.000Z" }),
    ];
    expect(orderChallenges(items, NOW).map((x) => x.id)).toEqual([
      "pending",
      "accepted-soon",
      "accepted-later",
      "cancelled-newer",
      "accepted-played",
      "declined-old",
    ]);
  });

  it("orders waiting challenges by the soonest answer deadline", () => {
    const items = [
      c("later", { status: "PENDING", startAt: "2026-12-26T18:00:00.000Z", responseDeadline: "2026-12-22T12:00:00.000Z" }),
      c("sooner", { status: "PENDING", startAt: "2026-12-27T18:00:00.000Z", responseDeadline: "2026-12-20T18:00:00.000Z" }),
    ];
    expect(orderChallenges(items, NOW).map((x) => x.id)).toEqual(["sooner", "later"]);
  });

  it("treats a pending challenge past its answer deadline as earlier, not waiting", () => {
    const items = [
      c("lapsed", { status: "PENDING", startAt: "2026-12-26T18:00:00.000Z", responseDeadline: "2026-12-20T11:00:00.000Z" }),
      c("accepted", { status: "ACCEPTED", startAt: "2026-12-24T18:00:00.000Z" }),
    ];
    expect(orderChallenges(items, NOW).map((x) => x.id)).toEqual(["accepted", "lapsed"]);
  });

  it("leaves the input untouched", () => {
    const items = [
      c("b", { status: "DECLINED", startAt: "2026-12-10T18:00:00.000Z" }),
      c("a", { status: "PENDING", startAt: "2026-12-26T18:00:00.000Z" }),
    ];
    orderChallenges(items, NOW);
    expect(items.map((x) => x.id)).toEqual(["b", "a"]);
  });
});

describe("challengeDock", () => {
  const noBooking = { book: false, bookAgain: false };

  it("docks the lime Accept with an outline Decline while the challenge waits for your answer", () => {
    expect(challengeDock({ availableActions: ["ACCEPT", "DECLINE"], booking: noBooking })).toEqual({
      lime: "accept",
      outlines: ["decline"],
    });
  });

  it("docks only Cancel challenge on a challenge you sent that waits for their answer", () => {
    expect(challengeDock({ availableActions: ["CANCEL"], booking: noBooking })).toEqual({ lime: null, outlines: ["cancel"] });
  });

  it("docks the lime Book a Pitch once accepted, when the Booking is yours to make", () => {
    expect(challengeDock({ availableActions: ["CANCEL"], booking: { book: true, bookAgain: false } })).toEqual({
      lime: "book",
      outlines: ["cancel"],
    });
  });

  it("docks Book again after the Pitch Owner declines or a Booking ends", () => {
    expect(challengeDock({ availableActions: ["CANCEL"], booking: { book: false, bookAgain: true } }).lime).toBe("book-again");
  });

  it("docks no lime button while the Pitch Owner decides, or for the Captain who doesn't book", () => {
    expect(challengeDock({ availableActions: ["CANCEL"], booking: noBooking })).toEqual({ lime: null, outlines: ["cancel"] });
  });

  it("docks nothing for a Player, or once the challenge is closed", () => {
    expect(challengeDock({ availableActions: [], booking: noBooking })).toEqual({ lime: null, outlines: [] });
  });

  it("keeps Accept as the one lime button even if a Booking step is offered", () => {
    expect(challengeDock({ availableActions: ["ACCEPT", "DECLINE"], booking: { book: true, bookAgain: false } }).lime).toBe("accept");
  });
});

describe("versus", () => {
  const challenge = {
    challengerTeam: { id: "a", name: "Atlas Hydra FC", elo: 1000, strength: 1140 },
    opponentTeam: { id: "e", name: "El Biar Sporting", elo: 990, strength: 1180 },
  };

  it("tags your Team You and the other by its part, on a challenge you sent", () => {
    expect(versus(challenge, "sent")).toEqual({
      challengerTag: "You",
      opponentTag: "Opponent",
      gap: "El Biar Sporting is 40 stronger than you",
    });
  });

  it("tags the other Team Challenger on a challenge you received, with the gap from your side", () => {
    expect(versus(challenge, "received")).toEqual({
      challengerTag: "Challenger",
      opponentTag: "You",
      gap: "Atlas Hydra FC is 40 weaker than you",
    });
  });

  it("says when the Teams are level", () => {
    const level = { ...challenge, opponentTeam: { ...challenge.opponentTeam, strength: 1140 } };
    expect(versus(level, "sent").gap).toBe("Level on Strength");
  });

  it("gives the Elo gap against an API that sends no Strength", () => {
    const older = {
      challengerTeam: { name: "Atlas Hydra FC", elo: 1011.4 },
      opponentTeam: { name: "El Biar Sporting", elo: 1051 },
    };
    expect(versus(older, "sent").gap).toBe("El Biar Sporting is 40 Elo above you");
    expect(versus(older, "received").gap).toBe("Atlas Hydra FC is 40 Elo below you");
    expect(versus({ ...older, opponentTeam: older.challengerTeam }, "sent").gap).toBe("Level on Elo");
  });
});
