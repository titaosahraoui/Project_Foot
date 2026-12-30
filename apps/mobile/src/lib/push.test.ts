import type { PushSettings } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { addNotNow, mayOffer, NEVER_OFFERED, pushState, pushView, type PushState } from "./push";

const DAY = 24 * 60 * 60 * 1000;

const settings = (ios: boolean, android: boolean): PushSettings => ({
  switches: { challengesAndBookings: true, matchDay: true, results: true, teams: true },
  available: { ios, android },
});

describe("pushState", () => {
  const ready = {
    hasPhone: true,
    platform: "ios",
    settings: settings(true, false),
    unreachable: false,
    permission: { granted: false, canAskAgain: true },
  } as const;

  it("is coming soon where push isn't switched on, or the app can't receive any", () => {
    expect(pushState({ ...ready, platform: "android" })).toBe("soon");
    expect(pushState({ ...ready, hasPhone: false, settings: undefined })).toBe("soon");
  });

  it("is coming soon even on a phone that already allows notifications", () => {
    expect(pushState({ ...ready, platform: "android", permission: { granted: true, canAskAgain: true } })).toBe("soon");
  });

  it("follows the phone's answer", () => {
    expect(pushState(ready)).toBe("off");
    expect(pushState({ ...ready, permission: { granted: true, canAskAgain: true } })).toBe("on");
    expect(pushState({ ...ready, permission: { granted: false, canAskAgain: false } })).toBe("refused");
  });

  it("waits for the API and the phone, and says when the API doesn't answer", () => {
    expect(pushState({ ...ready, settings: undefined })).toBe("checking");
    expect(pushState({ ...ready, permission: undefined })).toBe("checking");
    expect(pushState({ ...ready, settings: undefined, unreachable: true })).toBe("unreachable");
  });
});

describe("mayOffer", () => {
  const now = Date.parse("2026-12-29T12:00:00Z");
  const offer = { state: "off" as PushState, waitStarted: true, record: NEVER_OFFERED, now };

  it("offers after an action that starts a wait", () => {
    expect(mayOffer(offer)).toBe(true);
    expect(mayOffer({ ...offer, waitStarted: false })).toBe(false);
  });

  it.each(["soon", "checking", "unreachable", "on", "refused"] as const)("never offers while push is %s", (state) => {
    expect(mayOffer({ ...offer, state })).toBe(false);
  });

  it("waits until it knows what the Player answered before", () => {
    expect(mayOffer({ ...offer, record: undefined })).toBe(false);
  });

  it("stays away for 14 days after Not now", () => {
    const record = addNotNow(NEVER_OFFERED, now);
    expect(mayOffer({ ...offer, record, now: now + 14 * DAY - 1 })).toBe(false);
    expect(mayOffer({ ...offer, record, now: now + 14 * DAY })).toBe(true);
  });

  it("never comes back after the second Not now", () => {
    const record = addNotNow(addNotNow(NEVER_OFFERED, now), now + 20 * DAY);
    expect(mayOffer({ ...offer, record, now: now + 400 * DAY })).toBe(false);
  });
});

describe("pushView", () => {
  it("asks only where the phone would, and sends the Player to its settings once it won't", () => {
    expect(pushView("off")).toMatchObject({ word: "Off", action: "turnOn" });
    expect(pushView("refused")).toMatchObject({ word: "Not allowed", action: "settings" });
    expect(pushView("on")).toMatchObject({ word: "On", action: null });
    expect(pushView("soon")).toMatchObject({ word: "Coming soon", action: null });
  });
});
