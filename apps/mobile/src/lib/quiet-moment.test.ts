import { describe, expect, it } from "vitest";
import { isQuietMoment, pageKind, type Moment } from "./quiet-moment";
import { SHARED_PAGES } from "./shared-pages";

/** One second after arriving on Home, with nothing open and nothing touched. */
const onHome: Moment = {
  route: "HomeMain",
  appActive: true,
  occupied: false,
  arrivedAt: 10_000,
  touchedAt: null,
  now: 11_000,
};

describe("pageKind", () => {
  it.each([
    ["HomeMain", "page"],
    ["Notifications", "page"],
    ["PlayHome", "page"],
    ["TeamsList", "page"],
    ["ProfileMain", "page"],
    ["MatchDetail", "page"],
    ["Leaderboard", "page"],
    ["Login", "signIn"],
    ["Register", "signIn"],
    ["CreateTeam", "form"],
    ["JoinTeam", "form"],
    ["LookingForMatchEditor", "form"],
    ["SubmitScore", "sheet"],
    ["ProfileEdit", "sheet"],
    ["YourTeams", "sheet"],
    ["DivisionLadder", "sheet"],
    ["WhereYouPlay", "sheet"],
    ["PushOffer", "sheet"],
    ["NotificationSettings", "form"],
    ["ChoosePitch", "booking"],
    ["ChooseGameOption", "booking"],
    ["ChooseSlot", "booking"],
    ["BookingReview", "booking"],
  ])("%s is a %s", (route, kind) => {
    expect(pageKind(route)).toBe(kind);
  });

  it("knows every shared page", () => {
    for (const page of SHARED_PAGES) expect(pageKind(page), page).not.toBeNull();
  });

  it("doesn't know a tab, or no page at all", () => {
    expect(pageKind("Play")).toBeNull();
    expect(pageKind(undefined)).toBeNull();
    expect(pageKind("toString")).toBeNull();
  });
});

describe("isQuietMoment", () => {
  it("is quiet just after arriving on a normal page", () => {
    expect(isQuietMoment(onHome)).toBe(true);
  });

  it.each(["Login", "CreateTeam", "SubmitScore", "ChooseSlot", "Play", undefined])("is never quiet on %s", (route) => {
    expect(isQuietMoment({ ...onHome, route })).toBe(false);
  });

  it("waits while a dialog, a sheet or unsaved changes are open on a normal page", () => {
    expect(isQuietMoment({ ...onHome, occupied: true })).toBe(false);
  });

  it("waits while the app isn't in front", () => {
    expect(isQuietMoment({ ...onHome, appActive: false })).toBe(false);
  });

  it("waits for the page to settle", () => {
    expect(isQuietMoment({ ...onHome, now: 10_100 })).toBe(false);
  });

  it("is over once the Player has had time to start reading", () => {
    expect(isQuietMoment({ ...onHome, now: 14_000 })).toBe(false);
  });

  it("is over once the Player touches the page", () => {
    expect(isQuietMoment({ ...onHome, touchedAt: 10_500 })).toBe(false);
  });

  it("ignores the tap that brought them here", () => {
    expect(isQuietMoment({ ...onHome, touchedAt: 9_900 })).toBe(true);
  });
});
