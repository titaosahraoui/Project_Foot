import { describe, expect, it } from "vitest";
import { isQuietTime, pushGroupOf, toPushMessage } from "./push-message";

const notification = {
  id: "n1",
  recipientUserId: "u1",
  type: "BOOKING_CONFIRMED",
  title: "Booking Confirmed",
  body: "Your booking is confirmed.",
  resourceType: "booking",
  resourceId: "b1",
};
// Algiers is one hour ahead of UTC all year.
const messageAt = (iso: string) =>
  toPushMessage(notification, { token: "t", expiresAt: new Date(0), unreadCount: 3, now: new Date(iso) });

describe("isQuietTime", () => {
  it.each([
    ["2026-07-01T21:59:59Z", false], // 22:59 in Algiers
    ["2026-07-01T22:00:00Z", true], // 23:00
    ["2026-12-31T23:30:00Z", true], // 00:30
    ["2026-12-31T06:59:59Z", true], // 07:59
    ["2026-12-31T07:00:00Z", false], // 08:00
  ])("at %s is %s", (iso, quiet) => {
    expect(isQuietTime(new Date(iso))).toBe(quiet);
  });
});

describe("toPushMessage", () => {
  it("has sound by day", () => {
    expect(messageAt("2026-07-01T12:00:00Z")).toMatchObject({ sound: "default", badge: 3 });
    expect(messageAt("2026-07-01T12:00:00Z")).not.toHaveProperty("channelId");
  });

  it("has none at night, on either platform", () => {
    expect(messageAt("2026-07-01T23:00:00Z")).toMatchObject({ channelId: "quiet" });
    expect(messageAt("2026-07-01T23:00:00Z")).not.toHaveProperty("sound");
  });
});

describe("pushGroupOf", () => {
  it.each([
    ["CHALLENGE_REMINDER", "challengesAndBookings"],
    ["SCORE_REMINDER", "matchDay"],
    ["FIRST_DIVISION", "results"],
    ["TEAM_INVITATION", "teams"],
    ["TEAM_PLAYER_JOINED", "teams"],
  ])("puts %s under %s", (type, group) => {
    expect(pushGroupOf(type)).toBe(group);
  });

  it.each(["SCORE_SUBMITTED", "BOOKING_REQUESTED", "SOMETHING_NEW"])("never pushes %s", (type) => {
    expect(pushGroupOf(type)).toBeNull();
  });
});
