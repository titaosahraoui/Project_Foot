import { describe, expect, it } from "vitest";
import {
  notificationSchema,
  listNotificationsQuerySchema,
  paginatedNotificationsSchema,
  createNotificationInputSchema,
  markAllNotificationsReadResultSchema,
  pushTokenSchema,
  updatePushSwitchesSchema,
} from "./notification";

describe("Notification shared contracts (M13-T01)", () => {
  const validUuid = "11111111-2222-3333-4444-555555555555";
  const validUserId = "66666666-7777-8888-9999-000000000000";

  describe("notificationSchema", () => {
    it("parses valid notification with all fields including date objects", () => {
      const now = new Date();
      const parsed = notificationSchema.parse({
        id: validUuid,
        recipientUserId: validUserId,
        type: "CHALLENGE_RECEIVED",
        title: "New Match Challenge",
        body: "Team Alpha challenged you to a 5-a-side match.",
        resourceType: "challenge",
        resourceId: "chal-123",
        eventKey: "challenge:chal-123:created",
        readAt: null,
        createdAt: now,
      });

      expect(parsed.id).toBe(validUuid);
      expect(parsed.recipientUserId).toBe(validUserId);
      expect(parsed.readAt).toBeNull();
      expect(parsed.createdAt).toEqual(now);
    });

    it("parses valid notification with ISO strings for dates", () => {
      const isoNow = "2026-10-25T01:00:00.000Z";
      const parsed = notificationSchema.parse({
        id: validUuid,
        recipientUserId: validUserId,
        type: "BOOKING_CONFIRMED",
        title: "Booking Confirmed",
        body: "Your booking for Pitch 1 is confirmed.",
        resourceType: "booking",
        resourceId: "book-456",
        eventKey: "booking:book-456:confirmed",
        readAt: isoNow,
        createdAt: isoNow,
      });

      expect(parsed.readAt).toBe(isoNow);
      expect(parsed.createdAt).toBe(isoNow);
    });

    it("rejects invalid UUIDs", () => {
      expect(() =>
        notificationSchema.parse({
          id: "invalid-id",
          recipientUserId: validUserId,
          type: "TEST",
          title: "Title",
          body: "Body",
          eventKey: "key",
          readAt: null,
          createdAt: new Date(),
        }),
      ).toThrow();
    });
  });

  describe("listNotificationsQuerySchema", () => {
    it("applies default pagination and parses boolean unread filter", () => {
      const parsed1 = listNotificationsQuerySchema.parse({});
      expect(parsed1.page).toBe(1);
      expect(parsed1.pageSize).toBe(20);
      expect(parsed1.unread).toBeUndefined();

      const parsed2 = listNotificationsQuerySchema.parse({
        page: "2",
        pageSize: "10",
        unread: "true",
      });
      expect(parsed2.page).toBe(2);
      expect(parsed2.pageSize).toBe(10);
      expect(parsed2.unread).toBe(true);

      const parsed3 = listNotificationsQuerySchema.parse({
        unread: "false",
      });
      expect(parsed3.unread).toBe(false);

      const parsed4 = listNotificationsQuerySchema.parse({
        unread: true,
      });
      expect(parsed4.unread).toBe(true);
    });
  });

  describe("createNotificationInputSchema", () => {
    it("validates valid input and rejects missing required fields", () => {
      const input = {
        recipientUserId: validUserId,
        type: "MATCH_REMINDER",
        title: "Match Reminder",
        body: "Your match starts in 2 hours.",
        resourceType: "match",
        resourceId: "match-789",
        eventKey: "match:match-789:reminder:2h",
      };

      const parsed = createNotificationInputSchema.parse(input);
      expect(parsed.recipientUserId).toBe(validUserId);
      expect(parsed.type).toBe("MATCH_REMINDER");

      expect(() =>
        createNotificationInputSchema.parse({
          ...input,
          title: "",
        }),
      ).toThrow();

      expect(() =>
        createNotificationInputSchema.parse({
          ...input,
          eventKey: "",
        }),
      ).toThrow();
    });
  });

  describe("paginatedNotificationsSchema & markAllNotificationsReadResultSchema", () => {
    it("parses valid envelope", () => {
      const now = new Date();
      const envelope = paginatedNotificationsSchema.parse({
        items: [
          {
            id: validUuid,
            recipientUserId: validUserId,
            type: "CHALLENGE_RECEIVED",
            title: "Challenge",
            body: "You have a challenge",
            eventKey: "ch-1",
            readAt: null,
            createdAt: now,
          },
        ],
        page: 1,
        pageSize: 20,
        total: 1,
        unreadCount: 1,
      });

      expect(envelope.items).toHaveLength(1);
      expect(envelope.unreadCount).toBe(1);

      const result = markAllNotificationsReadResultSchema.parse({
        updatedCount: 5,
      });
      expect(result.updatedCount).toBe(5);
    });
  });
});

describe("push contracts (#319)", () => {
  it.each(["ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]", "ExpoPushToken[a-b_c]"])("accepts %s", (token) => {
    expect(pushTokenSchema.parse(token)).toBe(token);
  });

  it.each(["", "abc", "ExponentPushToken[]", "ExponentPushToken[a b]", "ExponentPushToken[a]x"])(
    "refuses %j",
    (token) => {
      expect(pushTokenSchema.safeParse(token).success).toBe(false);
    },
  );

  it("changes one switch at a time, and knows only its own", () => {
    expect(updatePushSwitchesSchema.parse({ matchDay: false })).toEqual({ matchDay: false });
    expect(updatePushSwitchesSchema.safeParse({ marketing: true }).success).toBe(false);
  });
});
