import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { NotificationDto } from "@footconnect/shared";
import { SHARED_PAGES } from "./shared-pages";
import {
  getNotificationMeta,
  groupByDay,
  inboxScore,
  isGone,
  resolveNotificationDeepLink,
} from "./notification-center";

describe("Notification Center Utilities (M13-T05)", () => {
  describe("getNotificationMeta", () => {
    it("gives each kind its own icon", () => {
      expect(getNotificationMeta("CHALLENGE_RECEIVED").icon).toBe("swords");
      expect(getNotificationMeta("BOOKING_CONFIRMED").icon).toBe("calendar");
      expect(getNotificationMeta("MATCH_REMINDER").icon).toBe("calendar-clock");
      expect(getNotificationMeta("SCORE_REQUESTED").icon).toBe("calendar-clock");
      expect(getNotificationMeta("OUTCOME_REPORTED").icon).toBe("shield-check");
      expect(getNotificationMeta("ELO_APPLIED").icon).toBe("trending-up");
      expect(getNotificationMeta("TEAM_INVITATION").icon).toBe("users");
      expect(getNotificationMeta("PROMOTION").icon).toBe("medal");
      expect(getNotificationMeta("FIRST_DIVISION").icon).toBe("medal");
      expect(getNotificationMeta("SOMETHING_NEW").icon).toBe("bell");
    });

    it("gives each kind its own colour and word, and an unknown kind the plain one", () => {
      expect(getNotificationMeta("CHALLENGE_ACCEPTED")).toMatchObject({ kind: "challenge", word: "Challenge" });
      expect(getNotificationMeta("BOOKING_DECLINED")).toMatchObject({ kind: "booking", word: "Booking" });
      expect(getNotificationMeta("RESULT_DISPUTED")).toMatchObject({ kind: "match", word: "Match" });
      expect(getNotificationMeta("OUTCOME_REPORTED")).toMatchObject({ kind: "outcome", word: "Booking outcome" });
      expect(getNotificationMeta("ELO_APPLIED")).toMatchObject({ kind: "elo", word: "Elo" });
      expect(getNotificationMeta("TEAM_INVITATION")).toMatchObject({ kind: "team", word: "Team" });
      expect(getNotificationMeta("PROMOTION")).toMatchObject({ kind: "division", word: "Division" });
      expect(getNotificationMeta("FIRST_DIVISION")).toMatchObject({ kind: "division", word: "Division" });
      expect(getNotificationMeta("TOURNAMENT_DRAWN")).toEqual({ kind: "tournament", icon: "trophy", word: "Tournament" });
      expect(getNotificationMeta("SYSTEM_ALERT")).toMatchObject({ kind: "other", icon: "bell", word: "Notification" });
    });
  });

  describe("inboxScore", () => {
    it("counts the unread out of all your notifications", () => {
      expect(inboxScore(2, 3)).toEqual({ unread: 2, total: 3, caughtUp: false, label: "Unread, 2 of 3" });
    });

    it("says you're all caught up with nothing unread", () => {
      expect(inboxScore(0, 3)).toMatchObject({ caughtUp: true, label: "Unread, 0 of 3. You're all caught up" });
    });
  });

  describe("isGone", () => {
    it("is gone when its page answers 404", () => {
      expect(isGone({ status: 404 })).toBe(true);
    });

    it("is not gone after a network or server failure", () => {
      expect(isGone({ status: 500 })).toBe(false);
      expect(isGone(new TypeError("Network request failed"))).toBe(false);
      expect(isGone(null)).toBe(false);
    });
  });

  describe("groupByDay", () => {
    const n = (createdAt: string) => ({ createdAt });

    it("groups notifications by Algiers day", () => {
      const now = new Date("2026-12-11T23:30:00Z"); // Sat 00:30 in Algiers
      const groups = groupByDay(
        [n("2026-12-11T23:10:00Z"), n("2026-12-11T20:00:00Z"), n("2026-12-09T10:00:00Z")],
        now,
      );
      expect(groups.map((g) => [g.title, g.items.length])).toEqual([
        ["Today", 1],
        ["Yesterday", 1],
        ["Earlier", 1],
      ]);
    });

    describe.each(["America/Los_Angeles", "Pacific/Kiritimati"])("on a phone set to %s", (zone) => {
      let saved: string | undefined;
      beforeEach(() => {
        saved = process.env.TZ;
        process.env.TZ = zone;
      });
      afterEach(() => {
        process.env.TZ = saved;
      });

      it("still groups by the Algiers day", () => {
        const now = new Date("2026-12-11T23:30:00Z"); // Sat 00:30 in Algiers
        const groups = groupByDay([n("2026-12-11T23:10:00Z"), n("2026-12-11T20:00:00Z")], now);
        expect(groups.map((g) => [g.title, g.items.length])).toEqual([
          ["Today", 1],
          ["Yesterday", 1],
        ]);
      });
    });

    it("leaves out empty groups", () => {
      const now = new Date("2026-12-11T12:00:00Z");
      const groups = groupByDay([n("2026-12-01T10:00:00Z")], now);
      expect(groups.map((g) => g.title)).toEqual(["Earlier"]);
    });
  });

  describe("resolveNotificationDeepLink", () => {
    const baseNotification: NotificationDto = {
      id: "notif-1",
      recipientUserId: "user-1",
      type: "CHALLENGE_RECEIVED",
      title: "Challenge",
      body: "Challenge body",
      resourceType: "challenge",
      resourceId: "chall-123",
      eventKey: "challenge:received:chall-123",
      readAt: null,
      createdAt: "2026-10-25T12:00:00.000Z",
    };

    it("resolves a challenge to ChallengeDetail, with preflight", () => {
      const link = resolveNotificationDeepLink(baseNotification);
      expect(link).toEqual({
        screen: "ChallengeDetail",
        params: { challengeId: "chall-123" },
        requiresPreflight: true,
      });
    });

    it("resolves a match to MatchDetail, with preflight", () => {
      const link = resolveNotificationDeepLink({
        ...baseNotification,
        type: "SCORE_REQUESTED",
        resourceType: "match",
        resourceId: "match-456",
      });
      expect(link).toEqual({
        screen: "MatchDetail",
        params: { matchId: "match-456" },
        requiresPreflight: true,
      });
    });

    it.each(["PROMOTION", "FIRST_DIVISION"])("opens the match a %s came from", (type) => {
      const link = resolveNotificationDeepLink({
        ...baseNotification,
        type,
        resourceType: "match",
        resourceId: "match-456",
      });
      expect(link).toEqual({ screen: "MatchDetail", params: { matchId: "match-456" }, requiresPreflight: true });
    });

    it("resolves a booking to UpcomingMatches, with preflight", () => {
      const link = resolveNotificationDeepLink({
        ...baseNotification,
        type: "BOOKING_CONFIRMED",
        resourceType: "booking",
        resourceId: "book-789",
      });
      expect(link).toEqual({
        screen: "UpcomingMatches",
        requiresPreflight: true,
      });
    });

    it("resolves an outcome to OutcomeReview", () => {
      const link = resolveNotificationDeepLink({
        ...baseNotification,
        type: "OUTCOME_REPORTED",
        resourceType: "outcome",
        resourceId: "outcome-101",
      });
      expect(link).toEqual({
        screen: "OutcomeReview",
        params: { outcomeId: "outcome-101" },
        requiresPreflight: false,
      });
    });

    it("opens Invitations for a personal invitation, and the Team for a Player who joined", () => {
      expect(
        resolveNotificationDeepLink({
          ...baseNotification,
          type: "TEAM_INVITATION",
          resourceType: "invitation",
          resourceId: "invitation-1",
        }),
      ).toEqual({ screen: "Invitations", requiresPreflight: false });
      expect(
        resolveNotificationDeepLink({
          ...baseNotification,
          type: "TEAM_PLAYER_JOINED",
          resourceType: "team",
          resourceId: "team-1",
        }),
      ).toMatchObject({ screen: "TeamDetail", params: { teamId: "team-1" } });
    });

    it("resolves an Elo notification without a resource to Leaderboard", () => {
      const link = resolveNotificationDeepLink({
        ...baseNotification,
        type: "ELO_APPLIED",
        resourceType: null,
        resourceId: null,
      });
      expect(link).toEqual({
        screen: "Leaderboard",
        requiresPreflight: false,
      });
    });

    it("names a screen and never a tab, so the page opens in the tab you're in", () => {
      const kinds: [string, string | null, string | null][] = [
        ["CHALLENGE_RECEIVED", "challenge", "c1"],
        ["SCORE_REQUESTED", "match", "m1"],
        ["BOOKING_CONFIRMED", "booking", "b1"],
        ["OUTCOME_REPORTED", "outcome", "o1"],
        ["TEAM_INVITATION", "team", "t1"],
        ["ELO_APPLIED", null, null],
      ];
      for (const [type, resourceType, resourceId] of kinds) {
        const link = resolveNotificationDeepLink({ ...baseNotification, type, resourceType, resourceId });
        expect(link, type).not.toBeNull();
        expect(link, type).not.toHaveProperty("tab");
      }
    });

    it("resolves a Team to TeamDetail, which every tab's stack holds", () => {
      const link = resolveNotificationDeepLink({
        ...baseNotification,
        type: "TEAM_INVITATION",
        resourceType: "team",
        resourceId: "team-9",
      });
      expect(link).toEqual({ screen: "TeamDetail", params: { teamId: "team-9" }, requiresPreflight: true });
    });

    it("resolves a tournament to its page, and its matches to theirs", () => {
      expect(resolveNotificationDeepLink({ type: "TOURNAMENT_DRAWN", resourceType: "tournament", resourceId: "t1" })).toEqual({
        screen: "Tournament",
        params: { tournamentId: "t1" },
        requiresPreflight: true,
      });
      expect(resolveNotificationDeepLink({ type: "SCORE_ENTERED", resourceType: "match", resourceId: "m1" })).toMatchObject({ screen: "MatchDetail" });
    });

    it("resolves a proposal or an offer to its page, which is only for its Host", () => {
      expect(resolveNotificationDeepLink({ type: "TOURNAMENT_OFFERED", resourceType: "tournament_proposal", resourceId: "t1" })).toEqual({
        screen: "TournamentProposal",
        params: { proposalId: "t1" },
        requiresPreflight: true,
      });
    });

    it("only names screens that every tab's stack holds", () => {
      const screens = [
        resolveNotificationDeepLink(baseNotification),
        resolveNotificationDeepLink({ ...baseNotification, resourceType: "match", resourceId: "m" }),
        resolveNotificationDeepLink({ ...baseNotification, resourceType: "booking", resourceId: "b" }),
        resolveNotificationDeepLink({ ...baseNotification, resourceType: "outcome", resourceId: "o" }),
        resolveNotificationDeepLink({ ...baseNotification, resourceType: "team", resourceId: "t" }),
        resolveNotificationDeepLink({ ...baseNotification, resourceType: "tournament", resourceId: "t" }),
        resolveNotificationDeepLink({ ...baseNotification, resourceType: "tournament_proposal", resourceId: "t" }),
        resolveNotificationDeepLink({ ...baseNotification, type: "ELO_APPLIED", resourceType: null, resourceId: null }),
      ].map((l) => l!.screen);
      for (const screen of screens) expect(SHARED_PAGES).toContain(screen);
    });

    it("returns null for a kind of resource the app doesn't know", () => {
      expect(resolveNotificationDeepLink({ ...baseNotification, resourceType: "zzz", resourceId: "z" })).toBeNull();
    });

    it("returns null for unknown notifications without resourceId", () => {
      const link = resolveNotificationDeepLink({
        ...baseNotification,
        type: "SYSTEM_ALERT",
        resourceType: null,
        resourceId: null,
      });
      expect(link).toBeNull();
    });
  });
});
