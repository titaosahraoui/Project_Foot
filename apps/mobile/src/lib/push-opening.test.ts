import type { PushData } from "@footconnect/shared";
import { describe, expect, it, vi } from "vitest";
import { resolveNotificationDeepLink } from "./notification-center";
import { watchOpenedPushes } from "./push-opening";

const ME = "0b0f3c1e-6f0e-4c39-9f07-0d8f8a1f0001";
const SOMEONE_ELSE = "0b0f3c1e-6f0e-4c39-9f07-0d8f8a1f0002";

const push = (over: Partial<PushData> = {}): PushData => ({
  notificationId: "0b0f3c1e-6f0e-4c39-9f07-0d8f8a1f0003",
  recipientUserId: ME,
  type: "CHALLENGE_ACCEPTED",
  resourceType: "challenge",
  resourceId: "c1",
  ...over,
});

function app({ player = ME as string | null, page = "HomeMain" as string | undefined } = {}) {
  let tap!: (data: unknown) => void;
  let front: { name: string; params?: object } | undefined = page ? { name: page } : undefined;
  const calls = { open: vi.fn(), openInbox: vi.fn(), closeSheet: vi.fn(), markRead: vi.fn(), refresh: vi.fn() };
  const watcher = watchOpenedPushes(
    (listener) => {
      tap = listener;
      return () => undefined;
    },
    { front: () => front, ...calls },
  );
  watcher.changePlayer(player);
  return {
    ...calls,
    tap: (data: unknown) => tap(data),
    signIn: watcher.changePlayer,
    show(name: string, params?: object) {
      front = { name, params };
      watcher.changePage();
    },
  };
}

describe("opening a push", () => {
  it.each([
    ["CHALLENGE_RECEIVED", "challenge"],
    ["CHALLENGE_ACCEPTED", "challenge"],
    ["CHALLENGE_DECLINED", "challenge"],
    ["CHALLENGE_CANCELLED", "challenge"],
    ["CHALLENGE_EXPIRED", "challenge"],
    ["CHALLENGE_REMINDER", "challenge"],
    ["BOOKING_REMINDER", "challenge"],
    ["BOOKING_CONFIRMED", "booking"],
    ["BOOKING_DECLINED", "booking"],
    ["BOOKING_CANCELLED", "booking"],
    ["BOOKING_EXPIRED", "booking"],
    ["MATCH_REMINDER", "match"],
    ["SCORE_REQUESTED", "match"],
    ["SCORE_REMINDER", "match"],
    ["MAJORITY_PENDING", "match"],
    ["RESULT_DISPUTED", "match"],
    ["RESULT_RESOLVED", "match"],
    ["ELO_APPLIED", "match"],
    ["PROMOTION", "match"],
    ["FIRST_DIVISION", "match"],
    ["OUTCOME_REPORTED", "outcome"],
    ["OUTCOME_RESOLVED", "outcome"],
  ])("opens the same page as the Inbox for %s, and marks it read", (type, resourceType) => {
    const { tap, open, markRead } = app();
    const data = push({ type, resourceType, resourceId: "r1" });
    tap(data);
    const inbox = resolveNotificationDeepLink(data)!;
    expect(inbox).not.toBeNull();
    expect(open.mock.calls).toEqual([[inbox.screen, inbox.params]]);
    expect(markRead.mock.calls).toEqual([[data.notificationId]]);
  });

  it("opens the Inbox for a kind of page this version of the app doesn't have", () => {
    const { tap, open, openInbox, markRead } = app();
    tap(push({ type: "SOMETHING_NEW", resourceType: "tournament" }));
    expect(openInbox).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
    expect(markRead).toHaveBeenCalledOnce();
  });

  it("ignores data that isn't ours", () => {
    const { tap, open, openInbox } = app();
    tap(undefined);
    tap({ hello: "world" });
    expect(open).not.toHaveBeenCalled();
    expect(openInbox).not.toHaveBeenCalled();
  });

  it("waits for the first page when the push started the app", () => {
    const { tap, open, show } = app({ player: null, page: undefined });
    tap(push());
    show("Home");
    expect(open).not.toHaveBeenCalled();
  });

  it("opens after sign-in, once the app's first page is there", () => {
    const { tap, open, signIn, show } = app({ player: null, page: "Login" });
    tap(push());
    signIn(ME);
    expect(open).not.toHaveBeenCalled();
    show("HomeMain");
    expect(open.mock.calls).toEqual([["ChallengeDetail", { challengeId: "c1" }]]);
    show("PlayHome");
    expect(open).toHaveBeenCalledOnce();
  });

  it("opens nothing for another account, not even when its own Player signs in later", () => {
    const { tap, open, markRead, signIn, show } = app({ player: null, page: "Login" });
    tap(push({ recipientUserId: SOMEONE_ELSE }));
    signIn(ME);
    show("HomeMain");
    signIn(null);
    show("Login");
    signIn(SOMEONE_ELSE);
    show("HomeMain");
    expect(open).not.toHaveBeenCalled();
    expect(markRead).not.toHaveBeenCalled();
  });

  it("opens only the last push tapped while signed out", () => {
    const { tap, open, signIn, show } = app({ player: null, page: "Login" });
    tap(push({ resourceId: "c1" }));
    tap(push({ resourceId: "c2" }));
    signIn(ME);
    show("HomeMain");
    expect(open.mock.calls).toEqual([["ChallengeDetail", { challengeId: "c2" }]]);
  });

  it.each(["TeamCard", "BookingReview"])("closes the sheet in front first (%s)", (page) => {
    const { tap, open, closeSheet } = app({ page });
    tap(push());
    expect(closeSheet).toHaveBeenCalledOnce();
    expect(closeSheet.mock.invocationCallOrder[0]).toBeLessThan(open.mock.invocationCallOrder[0]!);
  });

  it("waits while the Player is still asked where they play", () => {
    const { tap, open, closeSheet, show } = app({ page: "WhereYouPlay" });
    tap(push());
    expect(closeSheet).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    show("HomeMain");
    expect(open).toHaveBeenCalledOnce();
  });

  it("refreshes the page instead when it's already in front", () => {
    const { tap, open, refresh, show } = app();
    show("ChallengeDetail", { challengeId: "c1" });
    tap(push());
    expect(open).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalledOnce();
    show("ChallengeDetail", { challengeId: "c9" });
    tap(push());
    expect(open.mock.calls).toEqual([["ChallengeDetail", { challengeId: "c1" }]]);
  });
});
