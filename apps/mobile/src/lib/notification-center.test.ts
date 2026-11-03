import { describe, expect, it } from "vitest";
import type { NotificationDto } from "@footconnect/shared";
import {
  formatRelativeTime,
  getNotificationMeta,
  resolveNotificationDeepLink,
} from "./notification-center";

describe("Notification Center Utilities (M13-T05)", () => {
  describe("getNotificationMeta", () => {
    it("returns correct trophy icon and badge for challenge types", () => {
      const received = getNotificationMeta("CHALLENGE_RECEIVED");
      expect(received.icon).toBe("trophy");
      expect(received.badgeLabel).toBe("CHALLENGE");

      const accepted = getNotificationMeta("CHALLENGE_ACCEPTED");
      expect(accepted.icon).toBe("trophy");
      expect(accepted.badgeLabel).toBe("CHALLENGE");
    });

    it("returns correct calendar icon and badge for booking types", () => {
      const requested = getNotificationMeta("BOOKING_REQUESTED");
      expect(requested.icon).toBe("calendar");
      expect(requested.badgeLabel).toBe("BOOKING");

      const confirmed = getNotificationMeta("BOOKING_CONFIRMED");
      expect(confirmed.icon).toBe("calendar");
    });

    it("returns correct shield-check icon for outcome types", () => {
      const outcome = getNotificationMeta("OUTCOME_REPORTED");
      expect(outcome.icon).toBe("shield-check");
      expect(outcome.badgeLabel).toBe("OUTCOME");
    });

    it("returns award icon for score submissions and score requests", () => {
      const submitted = getNotificationMeta("SCORE_SUBMITTED");
      expect(submitted.icon).toBe("award");
      expect(submitted.badgeLabel).toBe("SCORE");

      const requested = getNotificationMeta("SCORE_REQUESTED");
      expect(requested.icon).toBe("award");
      expect(requested.badgeLabel).toBe("SCORE");
    });

    it("returns clock icon for majority pending consensus", () => {
      const consensus = getNotificationMeta("MAJORITY_PENDING");
      expect(consensus.icon).toBe("clock");
      expect(consensus.badgeLabel).toBe("CONSENSUS");
    });

    it("returns shield-alert icon for disputed results", () => {
      const dispute = getNotificationMeta("RESULT_DISPUTED");
      expect(dispute.icon).toBe("shield-alert");
      expect(dispute.badgeLabel).toBe("DISPUTED");
    });

    it("returns check icon for resolved results", () => {
      const resolved = getNotificationMeta("RESULT_RESOLVED");
      expect(resolved.icon).toBe("check");
      expect(resolved.badgeLabel).toBe("RESOLVED");
    });

    it("returns trending-up icon for Elo rating applied", () => {
      const elo = getNotificationMeta("ELO_APPLIED");
      expect(elo.icon).toBe("trending-up");
      expect(elo.badgeLabel).toBe("ELO RATING");
    });

    it("returns bell icon for match reminder", () => {
      const reminder = getNotificationMeta("MATCH_REMINDER");
      expect(reminder.icon).toBe("bell");
      expect(reminder.badgeLabel).toBe("REMINDER");
    });
  });

  describe("formatRelativeTime", () => {
    const fixedNow = new Date("2026-10-25T14:00:00.000Z");

    it("returns 'Just now' for timestamps less than 60 seconds ago", () => {
      const thirtySecAgo = new Date(fixedNow.getTime() - 30 * 1000);
      expect(formatRelativeTime(thirtySecAgo, fixedNow)).toBe("Just now");
    });

    it("returns minutes ago for timestamps under 1 hour", () => {
      const fifteenMinAgo = new Date(fixedNow.getTime() - 15 * 60 * 1000);
      expect(formatRelativeTime(fifteenMinAgo, fixedNow)).toBe("15m ago");
    });

    it("returns hours ago for timestamps under 24 hours", () => {
      const fourHoursAgo = new Date(fixedNow.getTime() - 4 * 60 * 60 * 1000);
      expect(formatRelativeTime(fourHoursAgo, fixedNow)).toBe("4h ago");
    });

    it("returns days ago for timestamps under 7 days", () => {
      const threeDaysAgo = new Date(fixedNow.getTime() - 3 * 24 * 60 * 60 * 1000);
      expect(formatRelativeTime(threeDaysAgo, fixedNow)).toBe("3d ago");
    });

    it("formats older timestamps with Algiers date time", () => {
      const twoWeeksAgo = new Date(fixedNow.getTime() - 14 * 24 * 60 * 60 * 1000);
      const formatted = formatRelativeTime(twoWeeksAgo, fixedNow);
      expect(formatted).toContain("Oct 11");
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

    it("resolves challenge deep link to Play -> ChallengeDetail with preflight", () => {
      const link = resolveNotificationDeepLink(baseNotification);
      expect(link).toEqual({
        tab: "Play",
        screen: "ChallengeDetail",
        params: { challengeId: "chall-123" },
        requiresPreflight: true,
      });
    });

    it("resolves match deep link to Play -> MatchDetail with preflight", () => {
      const link = resolveNotificationDeepLink({
        ...baseNotification,
        type: "SCORE_REQUESTED",
        resourceType: "match",
        resourceId: "match-456",
      });
      expect(link).toEqual({
        tab: "Play",
        screen: "MatchDetail",
        params: { matchId: "match-456" },
        requiresPreflight: true,
      });
    });

    it("resolves booking deep link to Play -> UpcomingMatches with preflight", () => {
      const link = resolveNotificationDeepLink({
        ...baseNotification,
        type: "BOOKING_CONFIRMED",
        resourceType: "booking",
        resourceId: "book-789",
      });
      expect(link).toEqual({
        tab: "Play",
        screen: "UpcomingMatches",
        requiresPreflight: true,
      });
    });

    it("resolves outcome deep link to Play -> OutcomeReview", () => {
      const link = resolveNotificationDeepLink({
        ...baseNotification,
        type: "OUTCOME_REPORTED",
        resourceType: "outcome",
        resourceId: "outcome-101",
      });
      expect(link).toEqual({
        tab: "Play",
        screen: "OutcomeReview",
        params: { outcomeId: "outcome-101" },
        requiresPreflight: false,
      });
    });

    it("resolves Elo rating notification without resourceId to Teams -> Leaderboard", () => {
      const link = resolveNotificationDeepLink({
        ...baseNotification,
        type: "ELO_APPLIED",
        resourceType: null,
        resourceId: null,
      });
      expect(link).toEqual({
        tab: "Teams",
        screen: "Leaderboard",
        requiresPreflight: false,
      });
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
