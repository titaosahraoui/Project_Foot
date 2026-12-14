import { expect, it } from "vitest";
import { statusStyle } from "./status-words";

it("pairs each status with its icon, tone and default word", () => {
  expect(statusStyle("waiting")).toEqual({ icon: "clock", tone: "warning", label: "Waiting" });
  expect(statusStyle("confirmed")).toEqual({ icon: "circle-check", tone: "success", label: "Confirmed" });
  expect(statusStyle("score-due")).toEqual({ icon: "pen-line", tone: "warning", label: "Score due" });
  expect(statusStyle("verified")).toEqual({ icon: "shield-check", tone: "success", label: "Verified" });
  expect(statusStyle("disputed")).toEqual({ icon: "triangle-alert", tone: "destructive", label: "Disputed" });
  expect(statusStyle("closed")).toEqual({ icon: "circle-x", tone: "muted", label: "Cancelled" });
});
