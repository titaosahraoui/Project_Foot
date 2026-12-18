import { expect, it } from "vitest";
import { outcomeStatus, outcomeWords, statusStyle } from "./status-words";

it("pairs each status with its icon, tone and default word", () => {
  expect(statusStyle("waiting")).toEqual({ icon: "clock", tone: "warning", label: "Waiting" });
  expect(statusStyle("confirmed")).toEqual({ icon: "circle-check", tone: "success", label: "Confirmed" });
  expect(statusStyle("score-due")).toEqual({ icon: "pen-line", tone: "warning", label: "Score due" });
  expect(statusStyle("verified")).toEqual({ icon: "shield-check", tone: "success", label: "Verified" });
  expect(statusStyle("disputed")).toEqual({ icon: "triangle-alert", tone: "destructive", label: "Disputed" });
  expect(statusStyle("closed")).toEqual({ icon: "circle-x", tone: "muted", label: "Cancelled" });
});

it("says what a Booking outcome means for the Team's reliability", () => {
  expect(outcomeWords("COMPLETED")).toEqual({
    headline: "The Pitch Owner reports the match was played.",
    effect: "It counts as a completed match for your reliability.",
  });
  expect(outcomeWords("NO_SHOW").headline).toBe("The Pitch Owner reports your Team didn't show up.");
  expect(outcomeWords("EXCLUDED_OWNER_CANCELLATION").effect).toBe("It doesn't count toward your reliability.");
});

it("shows a Booking outcome's state as a status", () => {
  expect(outcomeStatus("PENDING_RESPONSE")).toEqual({ kind: "waiting", label: "Waiting for your answer" });
  expect(outcomeStatus("ACCEPTED")).toEqual({ kind: "verified", label: "Accepted" });
  expect(outcomeStatus("DISPUTED")).toEqual({ kind: "disputed", label: "Disputed" });
  expect(outcomeStatus("RESOLVED")).toEqual({ kind: "verified", label: "Resolved by an Admin" });
});
