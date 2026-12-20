import type { ViewerActionQueueItem } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { actionDeck, presentActions, type HomeAction } from "./home-actions";

function item(fields: Partial<ViewerActionQueueItem> & Pick<ViewerActionQueueItem, "id" | "type">): ViewerActionQueueItem {
  return { canAct: true, createdAt: "2026-12-10T12:00:00Z", title: "", ...fields };
}

const now = new Date("2026-12-11T20:00:00Z");
const score = item({
  id: "s",
  type: "CAPTAIN_SCORE",
  matchId: "m1",
  bookingId: "b1",
  teamName: "Atlas Hydra FC",
  opponentTeamName: "Ben Aknoun Tigers",
  deadline: "2026-12-13T18:00:00Z",
});
const book = item({
  id: "b",
  type: "CAPTAIN_BOOK",
  challengeId: "c1",
  teamName: "Atlas Hydra FC",
  opponentTeamName: "El Biar Sporting",
  deadline: "2026-12-14T19:27:00Z",
});

describe("presentActions", () => {
  it("orders actions by deadline and words each kind", () => {
    expect(presentActions([book, score], { now, captainTeamCount: 1 })).toEqual([
      {
        id: "s",
        verb: "Submit the score",
        subject: "Atlas Hydra FC v Ben Aknoun Tigers",
        due: "Due in 46 h · Sun 13 Dec, 19:00",
        deadline: "2026-12-13T18:00:00Z",
        target: { screen: "MatchDetail", matchId: "m1" },
      },
      {
        id: "b",
        verb: "Book a Pitch",
        subject: "El Biar Sporting accepted your challenge",
        due: "By Mon 14 Dec, 20:27",
        deadline: "2026-12-14T19:27:00Z",
        challengeId: "c1",
        target: { screen: "ChoosePitch", challengeId: "c1" },
      },
    ]);
  });

  it("words the other Captain kinds", () => {
    const [answer, again, majority, review] = presentActions(
      [
        item({ id: "a", type: "CAPTAIN_ANSWER", challengeId: "c2", opponentTeamName: "Kouba Stars", deadline: "2026-12-12T10:00:00Z" }),
        item({ id: "g", type: "CAPTAIN_BOOK_AGAIN", challengeId: "c3", bookingId: "b3", opponentTeamName: "Casbah United", deadline: "2026-12-12T11:00:00Z" }),
        item({ id: "j", type: "CAPTAIN_MAJORITY", matchId: "m2", teamName: "Atlas Hydra FC", opponentTeamName: "Hydra Lions", deadline: "2026-12-12T12:00:00Z" }),
        item({
          id: "r",
          type: "CAPTAIN_REVIEW",
          bookingId: "b4",
          outcomeId: "o4",
          challengerTeamName: "Atlas Hydra FC",
          opponentTeamName: "Bab Ezzouar FC",
          deadline: "2026-12-12T13:00:00Z",
        }),
      ],
      { now, captainTeamCount: 1 },
    );
    expect(answer).toMatchObject({ verb: "Answer a challenge", subject: "From Kouba Stars", target: { screen: "ChallengeDetail", challengeId: "c2" } });
    expect(again).toMatchObject({
      verb: "Book again",
      subject: "No Pitch is booked yet for the match with Casbah United",
      target: { screen: "ChoosePitch", challengeId: "c3" },
    });
    expect(majority).toMatchObject({ verb: "Review the agreed score", subject: "Atlas Hydra FC v Hydra Lions", target: { screen: "MatchDetail", matchId: "m2" } });
    expect(review).toMatchObject({
      verb: "Review a Booking outcome",
      subject: "Atlas Hydra FC v Bab Ezzouar FC",
      target: { screen: "OutcomeReview", outcomeId: "o4", bookingId: "b4" },
    });
  });

  it("drops an item once its deadline has passed", () => {
    expect(presentActions([score], { now: new Date("2026-12-13T18:00:00Z"), captainTeamCount: 1 })).toEqual([]);
  });

  it("names the Team on each action when the viewer captains two Teams", () => {
    expect(presentActions([score], { now, captainTeamCount: 2 })[0]?.team).toBe("Atlas Hydra FC");
    expect(presentActions([score], { now, captainTeamCount: 1 })[0]?.team).toBeUndefined();
  });

  it("shows an unknown kind as a plain row that opens Notifications", () => {
    const newer = item({
      id: "x",
      type: "CAPTAIN_KIT_COLOURS" as never,
      title: "Confirm the kit colours",
      description: "Atlas Hydra FC v Casbah United",
    });
    expect(presentActions([newer], { now, captainTeamCount: 1 })).toEqual([
      { id: "x", verb: "Confirm the kit colours", subject: "Atlas Hydra FC v Casbah United", target: { screen: "Notifications" } },
    ]);
  });

  it("puts an item without a deadline last", () => {
    const newer = item({ id: "x", type: "CAPTAIN_KIT_COLOURS" as never, title: "Confirm the kit colours" });
    expect(presentActions([newer, score], { now, captainTeamCount: 1 }).map((a) => a.id)).toEqual(["s", "x"]);
  });
});

describe("actionDeck", () => {
  const known = (id: string): HomeAction => ({
    id,
    verb: "Submit the score",
    subject: "",
    target: { screen: "MatchDetail", matchId: id },
  });
  const unknown: HomeAction = { id: "u", verb: "Something new", subject: "", target: { screen: "Notifications" } };

  it("gives the lime button to the first card", () => {
    expect(actionDeck([known("a"), known("b")])).toEqual([
      { kind: "action", action: known("a"), primary: true },
      { kind: "action", action: known("b"), primary: false },
    ]);
  });

  it("leads with the card holding the lime button, and shows an unknown kind as a plain card after it", () => {
    expect(actionDeck([unknown, known("a"), known("b")])).toEqual([
      { kind: "action", action: known("a"), primary: true },
      { kind: "unknown", action: unknown },
      { kind: "action", action: known("b"), primary: false },
    ]);
  });

  it("holds Find an opponent when nothing is due", () => {
    expect(actionDeck([])).toEqual([{ kind: "find-opponent" }]);
  });

  it("holds no lime button when only unknown kinds are due", () => {
    expect(actionDeck([unknown])).toEqual([{ kind: "unknown", action: unknown }]);
  });
});
